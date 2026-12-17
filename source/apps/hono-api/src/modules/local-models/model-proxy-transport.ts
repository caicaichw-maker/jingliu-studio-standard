import type { AppContext } from '../../types';
import { ensureRequestId, setTraceStage } from '../../trace';

type TransportStage = 'request_submitted' | 'response_headers' | 'first_byte' | 'body_complete' | 'body_cancelled' | 'transport_failed';

/** Observe the transport without cloning, collecting or logging model content. */
export function modelProxyTransport(c: AppContext, fetcher: typeof fetch) {
  const requestId = ensureRequestId(c);
  const started = Date.now();
  let receivedHeaders = false;
  const report = (stage: TransportStage, meta: Record<string, unknown> = {}) => {
    setTraceStage(c, `model_proxy:${stage}`, meta);
    console.info(JSON.stringify({ ts: new Date().toISOString(), type: 'model_proxy_transport', requestId, stage, elapsedMs: Date.now() - started, ...meta }));
  };
  const observedFetch: typeof fetch = async (input, init) => {
    report('request_submitted');
    let response: Response;
    try {
      response = await fetcher(input, init);
    } catch (error: unknown) {
      report('transport_failed', { responseHeadersReceived: false, aborted: init?.signal?.aborted === true });
      throw error;
    }
    receivedHeaders = true;
    const providerId = response.headers.get('x-request-id') ?? response.headers.get('request-id');
    report('response_headers', { status: response.status, contentType: response.headers.get('content-type'), ...(providerId && /^[A-Za-z0-9_.:-]{1,160}$/.test(providerId) ? { providerRequestId: providerId } : {}) });
    if (!response.body) return response;
    const reader = response.body.getReader();
    let bytes = 0;
    let ended = false;
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const part = await reader.read();
          if (ended) return;
          if (part.done) {
            ended = true;
            report('body_complete', { bytes });
            reader.releaseLock();
            controller.close();
            return;
          }
          if (bytes === 0) report('first_byte', { status: response.status });
          bytes += part.value.byteLength;
          controller.enqueue(part.value);
        } catch (error: unknown) {
          if (ended) return;
          ended = true;
          report('transport_failed', { responseHeadersReceived: true, bytes, aborted: init?.signal?.aborted === true });
          reader.releaseLock();
          controller.error(error);
        }
      },
      async cancel(reason: unknown) {
        ended = true;
        report('body_cancelled', { bytes });
        try { await reader.cancel(reason); } finally { reader.releaseLock(); }
      },
    }, { highWaterMark: 0 });
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  };
  return { fetch: observedFetch, failureStage: () => receivedHeaders ? 'reading_response_body' : 'awaiting_response_headers' };
}
