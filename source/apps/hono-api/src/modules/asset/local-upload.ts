import type { LocalAssetStorageConfig } from './local-asset-storage';
import { writeLocalAssetBytes } from './local-asset-storage';

export const LOCAL_UPLOAD_MAX_BYTES = 30 * 1024 * 1024;

export async function persistLocalUpload(input: {
  config: LocalAssetStorageConfig;
  key: string;
  body: Uint8Array | ArrayBuffer | Blob;
}): Promise<number> {
  const bytes = input.body instanceof Uint8Array ? input.body
    : input.body instanceof ArrayBuffer ? new Uint8Array(input.body)
      : new Uint8Array(await input.body.arrayBuffer());
  if (!bytes.length || bytes.length > LOCAL_UPLOAD_MAX_BYTES) throw new Error('上传文件必须为 1 字节至 30 MB');
  await writeLocalAssetBytes({ config: input.config, key: input.key, bytes });
  return bytes.length;
}
