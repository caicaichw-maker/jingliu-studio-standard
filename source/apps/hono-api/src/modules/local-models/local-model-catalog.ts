import { resolveH3WorkflowConfig, h3VideoOptions } from '../../../../../packages/local-models/src/h3-workflow-config.mjs';
import { createHash } from 'node:crypto';
import type { WorkerEnv } from '../../types';
import type { NewApiModelDto, NewApiModelKind } from '../new-api-models/new-api-models.service';
import { LOCAL_OWNER_ID } from '../auth/local-identity';
import { modelRegistryFromEnv } from './local-models.service';
import { listConnectionModels } from '../../../../../packages/local-models/src/connection.mjs';
import { modelRequestKey } from '../../../../../packages/local-models/src/registry.mjs';
import { imageActionCapabilities } from '../../../../../packages/local-models/src/media.mjs';

/** Projects configured connections into the canvas catalog; no platform price is invented. */
export async function listLocalCatalog(env: WorkerEnv, options?: { enabled?: boolean; kind?: NewApiModelKind }): Promise<NewApiModelDto[]> {
  const registry = modelRegistryFromEnv(env);
  const connections = await registry.list(LOCAL_OWNER_ID);
  const selected = connections.filter(item => (options?.enabled === undefined || item.enabled === options.enabled) && (!options?.kind || item.kind === options.kind));
  const entries = await Promise.all(selected.map(async item => {
    const curatedVideoModels = item.kind === 'video' && Array.isArray(item.meta?.videoModels)
      ? item.meta.videoModels.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
      : [];
    const models = item.model
      ? [item.model]
      : curatedVideoModels.length > 0
        ? curatedVideoModels
        : item.enabled
          ? await listConnectionModels({ ...await registry.get(LOCAL_OWNER_ID, item.id), timeoutMs: Math.min(item.timeoutMs, 30000) })
          : [];
    return models.map(model => ({ ...item, model, requestModelKey: modelRequestKey(item.id, model) }));
  }));
  return entries.flat().map(item => {
    const endpoint = { chat: '/v1/chat/completions', responses: '/v1/responses', images: '/v1/images/generations', videos: '/v1/videos', 'volcengine-ark': '/api/v3/contents/generations/tasks', 'minimax-video': '/v1/video_generation', speech: '/v1/audio/speech', 'autodl-comfyui': `/api/v1/comfyui/comfyui_workflow/${item.model}` }[item.protocol];
    return {
      id: Number.parseInt(createHash('sha256').update(item.requestModelKey).digest('hex').slice(0, 12), 16),
      modelName: item.requestModelKey, requestModelKey: item.requestModelKey, routingAliases: [],
      displayLabel: `${item.name} · ${item.model}`, description: '使用自己的 API 连接', icon: null, tags: item.kind === 'audio' ? ['tapcanvas:audio-type=speech'] : [], vendorId: null,
      endpoints: [endpoint], runtimeEndpoints: [endpoint], kind: item.kind, enabled: item.enabled,
      syncOfficial: false, nameRule: 0, createdTime: 0, updatedTime: 0,
      meta: { ...(item.provider === 'autodl' ? { h3Workflow: resolveH3WorkflowConfig(item), videoOptions: h3VideoOptions(resolveH3WorkflowConfig(item)), cancelSupported: false } : item.meta),
        ...(item.kind === 'image' ? { imageActionCapabilities: imageActionCapabilities(item) } : {}),
        localConnectionId: item.id, upstreamModel: item.model, apiStyle: item.protocol, provider: item.provider },
    };
  });
}
