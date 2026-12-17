import { ModelConnectionError } from './connection.mjs';
import { H3_WORKFLOW_PRESETS, normalizeH3WorkflowConfig, h3ResolutionValue } from './h3-workflow-config.mjs';

export const H3_WORKFLOW_ID = 'minimax_h3_lightx2v_v5_15s';
export const H3_WORKFLOW_LABEL = 'H3 多图生视频 15 秒';
export const H3_VIDEO_OPTIONS = Object.freeze({
  durationOptions: Array.from({ length: 15 }, (_, index) => ({ value: index + 1, label: `${index + 1} 秒` })),
  sizeOptions: ['16:9', '9:16', '1:1'].map(value => ({ value, label: value, aspectRatio: value })),
  resolutionOptions: ['480p', '768p'].map(value => ({ value, label: value })),
  defaultResolution: '768p',
  maxReferenceImages: 9, supportsReferenceImages: true,
  supportsReferenceVideos: false, supportsReferenceAudios: false, supportsFirstLastFrame: false,
});

/** Codec for the explicitly configured H3 protocol, never a JSON/script executor. */
export function buildH3WorkflowBody(input, workflow = H3_WORKFLOW_PRESETS[0].config) {
  const config = normalizeH3WorkflowConfig(workflow);
  if (typeof input.prompt !== 'string' || !input.prompt.trim() || Array.from(input.prompt).length > 20000) throw new ModelConnectionError('H3 提示词应为 1 至 20000 字符');
  if (!Number.isInteger(input.duration) || input.duration < 1 || input.duration > config.maxDuration) throw new ModelConnectionError(`该 H3 工作流只支持 1 至 ${config.maxDuration} 整数秒，本次未提交`);
  const resolution = h3ResolutionValue(input.resolution, input.ratio);
  if (!['16:9', '9:16', '1:1'].includes(input.ratio) || !config.resolutionValues.includes(resolution)) throw new ModelConnectionError('该 H3 工作流不支持所选分辨率和画幅组合，本次未提交');
  if (!Array.isArray(input.references) || input.references.length < config.minImages || input.references.length > config.maxImages) throw new ModelConnectionError(`该 H3 工作流需要 ${config.minImages} 至 ${config.maxImages} 张参考图，不会自动合并或丢弃图片`);
  const body = { prompt: input.prompt, duration: input.duration, resolution };
  for (const [index, image] of input.references.entries()) {
    if (typeof image !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(image)) throw new ModelConnectionError('H3 参考图必须先读取为 PNG、JPEG 或 WebP Base64 图片');
    body[`ref_image_${index}`] = image;
  }
  const audios = input.audios ?? [];
  if (!Array.isArray(audios) || audios.length > config.maxAudios) throw new ModelConnectionError(`此 H3 工作流最多接受 ${config.maxAudios} 段音频参考，本次未提交`);
  for (const [index, audio] of audios.entries()) {
    if (typeof audio !== 'string' || !/^data:audio\/(mpeg|wav);base64,[A-Za-z0-9+/]+=*$/.test(audio)) throw new ModelConnectionError('H3 参考音频必须先读取为 MP3 或 WAV Base64 文件');
    body[`ref_audio_${index}`] = audio;
  }
  if (input.seed !== undefined) {
    if (!config.supportsSeed) throw new ModelConnectionError('此 H3 工作流未声明 seed 参数，请移除后重试');
    if (!Number.isSafeInteger(input.seed) || input.seed < 1 || input.seed > 999999999999999) throw new ModelConnectionError('H3 seed 应为 1 至 999999999999999 的整数');
    body.seed = input.seed;
  }
  return body;
}

/** Preserve all provider artifacts, including auxiliary files, rather than filtering them out. */
export function decodeH3Artifacts(results) {
  if (!Array.isArray(results) || !results.length) throw new ModelConnectionError('H3 已完成但未返回产物列表，请核对原任务；不会重新生成', 502, 'autodl_results_missing');
  return results.map((item, index) => {
    if (!item || typeof item !== 'object' || typeof item.url !== 'string') throw new ModelConnectionError(`H3 第 ${index + 1} 个产物缺少 URL，原始结果已保留`, 502, 'autodl_results_invalid');
    let url;
    try { url = new URL(item.url); } catch { throw new ModelConnectionError('H3 产物 URL 无效，原始结果已保留', 502, 'autodl_results_invalid'); }
    if (url.protocol !== 'https:' || url.username || url.password || ['localhost', '127.0.0.1', '::1'].includes(url.hostname)) throw new ModelConnectionError('H3 产物必须使用 HTTPS 公网地址，原始结果已保留', 502, 'autodl_results_invalid');
    const type = ['video', 'image', 'audio'].includes(item.type) ? item.type : 'file';
    const extension = typeof item.file_type === 'string' && /^[a-z0-9]{1,10}$/.test(item.file_type) ? item.file_type : 'bin';
    return { type, sourceUrl: item.url, extension, index };
  });
}
