export const HEIMA_IMAGE_UPLOAD_URL: string;
export function isHeimaBaseUrl(value: string): boolean;
export function isAicostBaseUrl(value: string): boolean;
export function isHeimaImageModel(value: string): boolean;
export function heimaImageMeta(): { imageOptions: { presetKey: string; supportsTextToImage: boolean; supportsImageToImage: boolean; supportsReferenceImages: boolean; aspectRatioOptions: string[]; defaultAspectRatio: string; qualityOptions: string[]; defaultQuality: string; imageSizeOptions: string[]; resolutionOptions: string[] } };
export function genericRelayImageMeta(): { imageOptions: { supportsTextToImage: boolean; supportsImageToImage: boolean; supportsReferenceImages: boolean; aspectRatioOptions: string[]; defaultAspectRatio: string; qualityOptions: string[]; defaultQuality: string; imageSizeOptions: string[]; resolutionOptions: string[] } };
