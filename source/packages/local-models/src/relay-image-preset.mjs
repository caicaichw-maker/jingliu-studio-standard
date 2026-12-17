// 开源标准版通用图片/视频中转预设（零硬编码私有中转站域名）
export const HEIMA_IMAGE_UPLOAD_URL = '';
export function isHeimaBaseUrl() { return false; }
export function isAicostBaseUrl() { return false; }
export function isHeimaImageModel() { return false; }
export function heimaImageMeta() { return {}; }
export function genericRelayImageMeta(options = {}) {
  return options && typeof options === 'object' ? { imageOptions: { ...options } } : {};
}
