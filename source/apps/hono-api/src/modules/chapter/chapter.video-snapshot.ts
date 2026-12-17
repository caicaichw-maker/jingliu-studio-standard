type Data = Record<string, unknown>;
const text = (value: unknown): string => typeof value === 'string' ? value.trim() : '';
const record = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
function results(data: Data): Data[] {
  const rows = Array.isArray(data.videoResults) ? data.videoResults.map(record).filter(row => text(row.url)) : [];
  const url = text(data.videoUrl);
  return url && !rows.some(row => row.url === url) ? [...rows, { url, ...(text(data.assetId) ? { assetId: data.assetId } : {}) }] : rows;
}
const receiptFields = ['status', 'progress', 'doubaoTransferId', 'doubaoPhase', 'doubaoAccountId', 'doubaoAccountName', 'doubaoMessage', 'doubaoResultAppliedTransferId', 'videoThumbnailUrl', 'videoTitle', 'videoDuration', 'videoPosterSource', 'videoPosterBackfillStatus', 'videoPosterBackfillError', 'error', 'lastError'] as const;

/** Independent canvas receipts retain all versions; complete history permits an explicit primary selection. */
export function mergeChapterVideoSnapshot(current: Data, incoming: Data): Data | null {
  if (text(current.kind).toLowerCase() !== 'video' || text(incoming.kind).toLowerCase() !== 'video'
    || !text(current.doubaoTransferId) && !text(incoming.doubaoTransferId)) return null;
  const previous = results(current), next = results(incoming);
  const byUrl = new Map(previous.map(row => [text(row.url), row]));
  for (const row of next) byUrl.set(text(row.url), { ...byUrl.get(text(row.url)), ...row });
  const mergedResults = [...byUrl.values()];
  const incomingUrls = new Set(next.map(row => text(row.url)));
  const carriesHistory = previous.every(row => incomingUrls.has(text(row.url)));
  const differentReceipt = text(current.doubaoTransferId) && text(incoming.doubaoTransferId)
    && current.doubaoTransferId !== incoming.doubaoTransferId;
  const stale = !carriesHistory || differentReceipt && incoming.doubaoPhase === 'completed';
  const merged: Data = { ...incoming };
  if (stale) for (const key of receiptFields) {
    if (Object.prototype.hasOwnProperty.call(current, key)) merged[key] = current[key];
    else delete merged[key];
  }
  const source = stale ? current : incoming;
  const sourceRows = stale ? previous : next;
  const index = typeof source.videoPrimaryIndex === 'number' ? source.videoPrimaryIndex : 0;
  const url = text(sourceRows[index]?.url) || text(source.videoUrl) || text(previous[0]?.url);
  const selected = byUrl.get(url);
  if (mergedResults.length) merged.videoResults = mergedResults;
  if (selected) {
    merged.videoUrl = url;
    merged.videoPrimaryIndex = mergedResults.findIndex(row => row.url === url);
    if (text(selected.assetId)) merged.assetId = selected.assetId;
    if (url !== text(current.videoUrl)) {
      merged.videoThumbnailUrl = selected.thumbnailUrl ?? null;
      merged.videoTitle = selected.title ?? null;
      merged.videoDuration = selected.duration ?? null;
    }
  }
  return merged;
}
