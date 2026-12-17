import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../types';
import { authMiddleware } from '../../middleware/auth';
import { listConnectionModels } from '../../../../../packages/local-models/src/connection.mjs';
import { localModelOwner, localModelRegistry } from './local-models.service';
import { ModelCatalogImageOptionsSchema, ModelCatalogVideoOptionsSchema } from '../model-catalog/model-catalog.schemas';
import { H3_WORKFLOW_PRESETS } from '../../../../../packages/local-models/src/h3-workflow-config.mjs';
import { isHeimaBaseUrl, heimaImageMeta } from '../../../../../packages/local-models/src/relay-image-preset.mjs';

const h3WorkflowSchema = z.object({ inputFormat: z.literal('h3-multiref-v1'), maxDuration: z.number().int().min(1).max(120), minImages: z.number().int().min(1).max(9), maxImages: z.number().int().min(1).max(9), maxAudios: z.number().int().min(0).max(3), resolutionValues: z.array(z.string()).min(1).max(30), supportsSeed: z.boolean() }).strict();

const videoRelaySchema = z.object({
  referenceTransport: z.enum(['auto', 'multipart', 'json-base64', 'upload-url']).optional(),
  imageUploadUrl: z.string().trim().max(500).optional(),
  imageField: z.enum(['auto', 'images', 'reference_images', 'input_reference']).optional(),
  seedanceAtRefs: z.boolean().optional(),
}).strict();

const profileSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100),
  provider: z.enum(['openai-compatible', 'deepseek', 'autodl']),
  baseUrl: z.string().optional(),
  apiKey: z.string().optional(),
  model: z.string().trim().optional(),
  kind: z.enum(['text','image','video','audio']),
  protocol: z.enum(['chat', 'responses','images','videos','volcengine-ark','minimax-video','speech','autodl-comfyui']),
  meta: z.object({
    textOptions: z.object({ structuredOutput: z.enum(['json_object','json_schema']), maxOutputTokens: z.number().int().min(256).max(65536).optional() }).strict().optional(),
    imageOptions: ModelCatalogImageOptionsSchema.optional(),
    videoOptions: ModelCatalogVideoOptionsSchema.optional(),
    videoModels: z.array(z.string().trim().min(1).max(160)).max(50).optional(),
    videoRelay: videoRelaySchema.optional(),
    h3Workflow: h3WorkflowSchema.optional(),
  }).strict().optional(),
  timeoutMs: z.number().int().min(1000).max(3_600_000).optional(),
  enabled: z.boolean(),
}).strict();

export const localModelsRouter = new Hono<AppEnv>();
localModelsRouter.use('*', authMiddleware);
localModelsRouter.get('/', async c => c.json(await localModelRegistry(c).list(localModelOwner(c))));
localModelsRouter.get('/workflows', c => c.json(H3_WORKFLOW_PRESETS));
// A catalog read requires an endpoint and credentials, but no selected model.
// Draft credentials are used for this request only and are never saved here.
localModelsRouter.post('/models', async c => {
  const parsed = profileSchema.pick({ id: true, provider: true, baseUrl: true, apiKey: true, timeoutMs: true }).safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: '请填写 API 地址与 Key 后读取模型列表', code: 'model_configuration_invalid' }, 400);
  const input = parsed.data;
  const apiKey = input.apiKey === undefined && input.id
    ? (await localModelRegistry(c).get(localModelOwner(c), input.id)).apiKey
    : input.apiKey || '';
  return c.json(await listConnectionModels({ ...input, apiKey }, fetch, c.req.raw.signal));
});
localModelsRouter.post('/', async c => {
  const supplied: unknown = await c.req.json();
  const value = supplied && typeof supplied === 'object' && !Array.isArray(supplied) ? supplied as Record<string,unknown> : null;
  if(value?.kind==='image'&&typeof value.baseUrl==='string'&&isHeimaBaseUrl(value.baseUrl)&&(!value.meta||typeof value.meta==='object'&&!Array.isArray(value.meta)&&!('imageOptions' in value.meta))) value.meta={...heimaImageMeta(),...(value.meta&&typeof value.meta==='object'?value.meta:{})};
  const input = profileSchema.safeParse(value);
  if (!input.success) return c.json({ error: '模型连接配置不完整', code: 'model_configuration_invalid', issues: input.error.issues }, 400);
  const imageOptions=input.data.meta?.imageOptions;
  if(input.data.kind==='image'&&input.data.enabled&&(!imageOptions||!(imageOptions.supportsTextToImage===true||imageOptions.supportsImageToImage===true||imageOptions.aspectRatioOptions.length||imageOptions.imageSizeOptions.length||imageOptions.resolutionOptions.length||imageOptions.qualityOptions.length||imageOptions.defaultAspectRatio||imageOptions.defaultImageSize||imageOptions.defaultResolution||imageOptions.defaultQuality))){
    return c.json({error:'启用图片连接前，请填写服务商支持的图片规格参数（imageOptions）；未提交任何生成请求。',code:'image_model_capabilities_required'},400);
  }
  if (input.data.provider === 'autodl' && (input.data.meta?.imageOptions || input.data.meta?.videoOptions || input.data.meta?.videoModels || input.data.meta?.videoRelay)) return c.json({ error: '请通过 H3 工作流规格配置能力，不要另填模型规格 JSON', code: 'model_configuration_invalid' }, 400);
  if (input.data.provider !== 'autodl' && input.data.meta?.h3Workflow) return c.json({ error: 'H3 工作流规格仅适用于 AutoDL 连接', code: 'model_configuration_invalid' }, 400);
  const uploadUrl = input.data.meta?.videoRelay?.imageUploadUrl;
  if (uploadUrl) {
    try {
      const parsedUpload = new URL(uploadUrl);
      if (!['http:', 'https:'].includes(parsedUpload.protocol) || parsedUpload.username || parsedUpload.password) {
        return c.json({ error: '配套图床上传地址必须是有效的 http/https 地址', code: 'model_configuration_invalid' }, 400);
      }
    } catch {
      return c.json({ error: '配套图床上传地址必须是有效的 http/https 地址', code: 'model_configuration_invalid' }, 400);
    }
  }
  return c.json(await localModelRegistry(c).save(localModelOwner(c), input.data));
});
localModelsRouter.delete('/:id', async c => {
  await localModelRegistry(c).remove(localModelOwner(c), c.req.param('id'));
  return c.body(null, 204);
});
// Explicit catalog check only. Saving settings never invokes a paid generation.
localModelsRouter.get('/:id/models', async c => {
  const profile = await localModelRegistry(c).get(localModelOwner(c), c.req.param('id'));
  return c.json(await listConnectionModels(profile, fetch, c.req.raw.signal));
});
