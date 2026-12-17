import { Readable } from "node:stream";

type HonoLike = {
	fetch: (req: Request, env?: unknown, ctx?: unknown) => Promise<Response> | Response;
};

type ExpressLikeRequest = {
	headers?: Record<string, string | string[] | undefined>;
	protocol?: string;
	originalUrl?: string;
	url?: string;
	method?: string;
	on?: (event: "aborted", listener: () => void) => void;
	removeListener?: (event: "aborted", listener: () => void) => void;
};

type ExpressLikeResponse = {
	statusCode: number;
	headersSent?: boolean;
	writableEnded?: boolean;
	destroyed?: boolean;
	destroy?: () => void;
	flushHeaders?: () => void;
	setHeader: (name: string, value: string | string[]) => void;
	end: (chunk?: string) => void;
	on: (
		event: "error" | "close" | "finish",
		listener: (error?: Error) => void,
	) => void;
	removeListener?: (event: "error" | "close" | "finish", listener: (error?: Error) => void) => void;
};

function hasResponseStarted(res: ExpressLikeResponse): boolean {
	return Boolean(res.headersSent || res.writableEnded || res.destroyed);
}

function buildRequestFromExpress(req: ExpressLikeRequest, signal: AbortSignal): Request {
	const host = String(req.headers?.host || "localhost");
	const proto = String(req.protocol || "http");
	const url = new URL(String(req.originalUrl || req.url || "/"), `${proto}://${host}`);

	const headers = new Headers();
	for (const [key, value] of Object.entries(req.headers || {})) {
		if (typeof value === "undefined") continue;
		if (Array.isArray(value)) {
			value.forEach((v) => headers.append(key, String(v)));
			continue;
		}
		headers.set(key, String(value));
	}

	const method = String(req.method || "GET").toUpperCase();
	const hasBody = !(method === "GET" || method === "HEAD");
	const body = hasBody ? Readable.toWeb(req as unknown as Readable) as unknown as ReadableStream<Uint8Array> : undefined;

	const init: RequestInit & { duplex?: "half" } = {
		method,
		headers,
		body,
		signal,
		// Required by Node fetch when the body is a stream.
		...(hasBody ? { duplex: "half" as const } : {}),
	};
	return new Request(url, init);
}

async function writeResponseToExpress(
	res: ExpressLikeResponse,
	response: Response,
): Promise<void> {
	res.statusCode = response.status;

	const setCookies =
		typeof (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie ===
		"function"
			? (
					response.headers as Headers & {
						getSetCookie: () => string[];
					}
				).getSetCookie()
			: [];
	if (Array.isArray(setCookies) && setCookies.length) {
		res.setHeader("Set-Cookie", setCookies);
	}

	response.headers.forEach((value, key) => {
		if (key.toLowerCase() === "set-cookie") return;
		res.setHeader(key, value);
	});

	if (!response.body) {
		res.end();
		return;
	}

	const nodeStream = Readable.fromWeb(response.body as never);
	// Publish the real response headers even while the upstream body is idle.
	res.flushHeaders?.();
	await new Promise<void>((resolve, reject) => {
		const cleanup = () => {
			res.removeListener?.("error", fail);
			res.removeListener?.("close", close);
			res.removeListener?.("finish", finish);
		};
		const fail = (error?: Error) => {
			cleanup();
			nodeStream.destroy();
			reject(error ?? new Error("Response stream failed"));
		};
		const close = () => {
			cleanup();
			// A disconnected client must cancel the Web stream, not leave it reading.
			nodeStream.destroy();
			resolve();
		};
		const finish = () => { cleanup(); resolve(); };
		nodeStream.on("error", fail);
		res.on("error", fail);
		res.on("close", close);
		res.on("finish", finish);
		// The boundary also accepts small test doubles; production res is a ServerResponse.
		nodeStream.pipe(res as unknown as NodeJS.WritableStream);
	});
}

export function mountHonoToExpress(
	expressApp: { use: (handler: (req: ExpressLikeRequest, res: ExpressLikeResponse) => Promise<void>) => void },
	honoApp: HonoLike,
	env: unknown,
): void {
	// Delegate everything to Hono (keep existing routes/OpenAPI/docs intact).
	expressApp.use(async (req: ExpressLikeRequest, res: ExpressLikeResponse) => {
		const controller = new AbortController();
		const abort = () => controller.abort(new DOMException("Client disconnected", "AbortError"));
		const onClose = () => { if (!res.writableEnded) abort(); };
		req.on?.("aborted", abort);
		res.on("close", onClose);
		try {
			const request = buildRequestFromExpress(req, controller.signal);
			const ctx = {
				waitUntil: (p: Promise<unknown>) => {
					p.catch((err) => {
						// eslint-disable-next-line no-console
						console.warn("[api] waitUntil rejected", err);
					});
				},
			};
			const response = await honoApp.fetch(request, env, ctx);
			if (controller.signal.aborted || res.destroyed) {
				await response.body?.cancel();
				return;
			}
			await writeResponseToExpress(res, response);
		} catch (err) {
			if (controller.signal.aborted || res.destroyed) return;
			// If headers/body were already started, the original error must be logged,
			// but we must not try to send a second response.
			if (hasResponseStarted(res)) {
				// eslint-disable-next-line no-console
				console.error("[api] response failed after headers sent", err);
				res.destroy?.();
				return;
			}
			res.statusCode = 500;
			res.setHeader("Content-Type", "application/json; charset=utf-8");
			res.end(
				JSON.stringify({
					error: "internal_error",
					message: err instanceof Error ? err.message : String(err),
				}),
			);
		} finally {
			req.removeListener?.("aborted", abort);
			res.removeListener?.("close", onClose);
		}
	});
}
