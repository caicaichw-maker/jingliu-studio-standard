function record(value: unknown): Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }

export function projectApiVideoResult(raw: unknown, input: { nodeId: string; assetId: string; url: string; originalPrompt: string; taskId: string; complete?: boolean }): { graph: Record<string, unknown>; warning: string } {
  const graph = record(raw), nodes = Array.isArray(graph.nodes) ? graph.nodes.map(record) : [];
  const node = nodes.find(value => value.id === input.nodeId), data = record(node?.data);
  if (!node || data.kind !== 'video') return { graph, warning: 'H3 视频已保存到素材库，原节点已移除或类型变化，未覆盖其他节点' };
  const results: unknown[] = Array.isArray(data.videoResults) ? data.videoResults : [];
  const existing = results.findIndex(value => record(value).assetId === input.assetId || record(value).url === input.url);
  const videoResults = existing >= 0 ? results : [...results, { url: input.url, assetId: input.assetId, title: 'H3 视频', taskId: input.taskId }];
  const appliedH3Id = typeof data.h3PromptAppliedId === 'string' ? data.h3PromptAppliedId : '';
  const appliedH3Version = appliedH3Id && Array.isArray(data.h3PromptVersions)
    ? data.h3PromptVersions.map(record).find(value => value.id === appliedH3Id)
    : undefined;
  const matchesAppliedH3 = Boolean(
    appliedH3Version
    && String(appliedH3Version.prompt || '') === input.originalPrompt
    && String(appliedH3Version.sourcePrompt || '') === String(data.prompt || ''),
  );
  const promptChanged = String(data.prompt || '') !== input.originalPrompt && !matchesAppliedH3;
  const changed = promptChanged || input.complete === false;
  const patch = changed ? { ...data, videoResults } : { ...data, videoResults, videoUrl: input.url, assetId: input.assetId, videoPrimaryIndex: existing >= 0 ? existing : videoResults.length - 1, status: 'success' };
  return { graph: { ...graph, nodes: nodes.map(value => value.id === input.nodeId ? { ...value, data: patch } : value) }, warning: promptChanged ? 'H3 视频已加入节点历史，当前提示词已变化，未替换当前主结果' : input.complete === false ? 'H3 视频已加入节点历史，其他产物仍待保存，暂未替换当前主结果' : '' };
}
