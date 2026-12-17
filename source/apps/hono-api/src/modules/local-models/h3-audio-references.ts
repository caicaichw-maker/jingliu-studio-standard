import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { AppContext } from '../../types';
import { AppError } from '../../middleware/error';
import { readLocalAsset, resolveLocalAssetStorageConfig } from '../asset/local-asset-storage';

export const H3AudioReferencesSchema = z.array(z.object({ url: z.string().min(1), name: z.string().max(500), usage: z.string().max(4000) }).strict()).max(3);
const MAX_BYTES = 32 * 1024 * 1024;

/** Resolve uploaded assets locally; AutoDL must never receive localhost URLs. */
export async function readH3AudioReference(c: AppContext, raw: string) {
  const url = new URL(raw, c.req.url), storage = resolveLocalAssetStorageConfig();
  let response: Response;
  if (storage && ['localhost', '127.0.0.1', 'api'].includes(url.hostname) && url.pathname.startsWith('/assets/local/')) {
    const asset = await readLocalAsset({ config: storage, key: decodeURIComponent(url.pathname.slice('/assets/local/'.length)) });
    if (asset.contentLength > MAX_BYTES) throw new AppError('参考音频超过本机 32 MB 读取上限，请先裁剪或压缩');
    response = new Response(asset.stream, { headers: { 'Content-Type': asset.contentType } });
  } else {
    if (url.protocol !== 'https:' || url.username || url.password || ['localhost', '127.0.0.1', '::1'].includes(url.hostname)) throw new AppError('请上传 MP3/WAV 音频，或填写公开可读取的 HTTPS 音频地址');
    response = await fetch(url, { redirect: 'error', signal: AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(30000)]) });
  }
  if (!response.ok) throw new AppError(`参考音频读取失败（${response.status}），本次未提交`, { status: 502 });
  const length = Number(response.headers.get('content-length'));
  if (length > MAX_BYTES) throw new AppError('参考音频超过本机 32 MB 读取上限');
  const reader = response.body?.getReader();
  if (!reader) throw new AppError('参考音频没有可读取的数据');
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.length;
      if (size > MAX_BYTES) throw new AppError('参考音频超过本机 32 MB 读取上限');
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  const bytes = Buffer.concat(chunks);
  const wav = bytes.length > 12 && bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WAVE';
  const mp3 = bytes.length > 3 && (bytes.subarray(0, 3).toString() === 'ID3' || bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (!wav && !mp3) throw new AppError('参考音频实际内容不是 MP3/WAV，请转换后重新上传；本次未提交');
  return { dataUrl: `data:audio/${wav ? 'wav' : 'mpeg'};base64,${bytes.toString('base64')}`, contentHash: createHash('sha256').update(bytes).digest('hex') };
}
