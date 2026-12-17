type Data = Record<string, unknown>;
const IMAGE_KINDS = new Set(["image", "imageedit", "storyboardimage"]);
const RUNTIME_FIELDS = ["status", "progress", "taskId", "imageTaskId", "imageTaskKind", "runToken", "lastResult", "lastError", "error", "errorMessage", "providerStatus", "httpStatus", "isQuotaExceeded"] as const;
function text(value: unknown): string { return typeof value === "string" ? value.trim() : ""; }
function record(value: unknown): Data { return value && typeof value === "object" && !Array.isArray(value) ? value as Data : {}; }
function images(data: Data): Data[] {
  const items = Array.isArray(data.imageResults) ? data.imageResults.map(record).filter(item => text(item.url)) : [];
  const url = text(data.imageUrl);
  return url && !items.some(item => text(item.url) === url) ? [...items, { url }] : items;
}
function receipt(data: Data): string { return text(data.imageTaskId) || text(data.taskId) || text(record(data.lastResult).id); }

/** Preserve pictures as append-only history, while allowing an explicit new image attempt. */
export function mergeChapterImageSnapshot(current: Data, incoming: Data): Data | null {
  if (!IMAGE_KINDS.has(text(current.kind).toLowerCase())) return null;
  const previous = images(current);
  if (!previous.length) return null;
  const next = images(incoming);
  const previousUrls = new Set(previous.map(item => text(item.url)));
  const nextUrls = new Set(next.map(item => text(item.url)));
  const carriesHistory = [...previousUrls].every(url => nextUrls.has(url));
  const hasNewImage = next.some(item => !previousUrls.has(text(item.url)));
  const sameRun = !!text(incoming.runToken) && text(incoming.runToken) === text(current.runToken);
  const explicitNewRun = carriesHistory && !!text(incoming.runToken) && !sameRun && (
    (incoming.status === "queued" && !receipt(incoming)) ||
    (!!text(incoming.imageTaskId) && receipt(incoming) !== receipt(current))
  );
  const activeRun = ["queued", "running", "error"].includes(text(current.status)) && !!text(current.imageTaskId);
  const sameReceipt = !!receipt(incoming) && receipt(incoming) === receipt(current);
  const acceptsRuntime = hasNewImage || explicitNewRun || (activeRun && sameRun) || (incoming.status === "success" && carriesHistory && (sameRun || sameReceipt));
  const merged: Data = { ...incoming };
  if (!acceptsRuntime) for (const key of RUNTIME_FIELDS) {
    if (key in current) merged[key] = current[key]; else delete merged[key];
  }
  const byUrl = new Map(previous.map(item => [text(item.url), item]));
  for (const item of next) byUrl.set(text(item.url), { ...byUrl.get(text(item.url)), ...item });
  const results = [...byUrl.values()];
  const primary = acceptsRuntime && text(incoming.imageUrl) ? text(incoming.imageUrl) : text(current.imageUrl);
  merged.imageResults = results;
  if (primary) {
    merged.imageUrl = primary;
    merged.imagePrimaryIndex = results.findIndex(item => text(item.url) === primary);
    const selected = byUrl.get(primary);
    if (text(selected?.assetId)) merged.assetId = selected!.assetId;
  }
  return merged;
}
