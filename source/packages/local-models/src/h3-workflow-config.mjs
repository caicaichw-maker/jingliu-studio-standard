import { ModelConnectionError } from './connection.mjs';

const suffixes = { '16:9': '横', '9:16': '竖', '1:1': '(1:1)' };
export const H3_WORKFLOW_PRESETS = Object.freeze([
  { id: 'minimax_h3_lightx2v_v5_15s', label: 'H3 多图生视频 15 秒', config: { inputFormat: 'h3-multiref-v1', maxDuration: 15, minImages: 1, maxImages: 9, maxAudios: 0, resolutionValues: ['480p横', '480p竖', '480p(1:1)', '768p横', '768p竖', '768p(1:1)'], supportsSeed: true } },
  { id: 'minimax_h3_zm_nono', label: 'H3 影视画质 · 9 图 3 音频', config: { inputFormat: 'h3-multiref-v1', maxDuration: 15, minImages: 1, maxImages: 9, maxAudios: 3, resolutionValues: ['480p横', '480p竖', '768p横', '768p竖', '960p横', '960p竖'], supportsSeed: false } },
]);

/** Accept an ID, official task endpoint, or official workflow page; never arbitrary hosts. */
export function normalizeH3WorkflowId(value) {
  let id = String(value || '').trim();
  if (id.startsWith('/') || id.startsWith('https://')) {
    let url;
    try { url = new URL(id, 'https://autodl.art'); } catch { throw new ModelConnectionError('请填写工作流 ID 或 AutoDL 提交任务链接'); }
    if (url.origin !== 'https://autodl.art' || url.username || url.password || url.search || url.hash) throw new ModelConnectionError('工作流链接必须来自 https://autodl.art，不能包含密钥或查询参数');
    const match = /^\/(?:api\/v1\/comfyui\/comfyui_workflow|large-model\/comfyui)\/([A-Za-z0-9_-]+)\/?$/.exec(url.pathname);
    if (!match) throw new ModelConnectionError('请复制提交任务链接或工作流 ID，不要复制查询任务链接');
    id = match[1];
  }
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || id === 'result') throw new ModelConnectionError('工作流 ID 只能包含字母、数字、下划线和短横线');
  return id;
}

/** Validate protocol facts only. No execution of user JSON, scripts, or expressions. */
export function normalizeH3WorkflowConfig(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ModelConnectionError('请填写 H3 工作流规格');
  const allowed = ['inputFormat', 'maxDuration', 'minImages', 'maxImages', 'maxAudios', 'resolutionValues', 'supportsSeed'];
  if (Object.keys(value).some(key => !allowed.includes(key)) || value.inputFormat !== 'h3-multiref-v1') throw new ModelConnectionError('工作流必须采用 H3 多图多音频参数格式');
  for (const [field, min, max] of [['maxDuration', 1, 120], ['minImages', 1, 9], ['maxImages', 1, 9], ['maxAudios', 0, 3]]) {
    if (!Number.isSafeInteger(value[field]) || value[field] < min || value[field] > max) throw new ModelConnectionError(`工作流规格 ${field} 应为 ${min} 至 ${max} 的整数`);
  }
  if (value.minImages > value.maxImages) throw new ModelConnectionError('参考图最少数量不能大于最多数量');
  if (!Array.isArray(value.resolutionValues) || !value.resolutionValues.length || value.resolutionValues.length > 30 || value.resolutionValues.some(item => typeof item !== 'string' || !/^\d{3,4}p(?:横|竖|\(1:1\))$/.test(item)) || new Set(value.resolutionValues).size !== value.resolutionValues.length) throw new ModelConnectionError('请填写不重复的实际分辨率枚举，例如 768p横、768p竖');
  if (typeof value.supportsSeed !== 'boolean') throw new ModelConnectionError('请明确工作流是否支持 seed');
  return { inputFormat: value.inputFormat, maxDuration: value.maxDuration, minImages: value.minImages, maxImages: value.maxImages, maxAudios: value.maxAudios, resolutionValues: [...value.resolutionValues], supportsSeed: value.supportsSeed };
}

export function resolveH3WorkflowConfig(profile) {
  const id = normalizeH3WorkflowId(profile.model);
  const declared = profile.meta?.h3Workflow;
  if (declared !== undefined) return normalizeH3WorkflowConfig(declared);
  const preset = H3_WORKFLOW_PRESETS.find(item => item.id === id);
  if (!preset) throw new ModelConnectionError('此工作流没有配置规格，请在连接设置填写后再使用');
  return normalizeH3WorkflowConfig(preset.config);
}

export function h3ResolutionValue(resolution, ratio) {
  return `${resolution}${suffixes[ratio] || ''}`;
}

export function h3VideoOptions(config) {
  const normalized = normalizeH3WorkflowConfig(config);
  const ratios = Object.entries(suffixes).filter(([, suffix]) => normalized.resolutionValues.some(value => value.endsWith(suffix))).map(([ratio]) => ratio);
  const resolutions = [...new Set(normalized.resolutionValues.map(value => value.replace(/(?:横|竖|\(1:1\))$/, '')))];
  return {
    durationOptions: Array.from({ length: normalized.maxDuration }, (_, i) => ({ value: i + 1, label: `${i + 1} 秒` })),
    sizeOptions: ratios.map(value => ({ value, label: value, aspectRatio: value })),
    resolutionOptions: resolutions.map(value => ({ value, label: value })),
    ...(resolutions.includes('768p') ? { defaultResolution: '768p' } : {}),
    minReferenceImages: normalized.minImages, maxReferenceImages: normalized.maxImages,
    ...(normalized.maxAudios ? { maxReferenceAudios: normalized.maxAudios } : {}),
    supportsReferenceImages: true, supportsReferenceAudios: normalized.maxAudios > 0,
    supportsReferenceVideos: false, supportsFirstLastFrame: false,
  };
}
