import { submitH3Video, pollH3Video } from './autodl-video-tasks';
import { createHash, randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import type { AppContext } from '../../types';
import { AppError } from '../../middleware/error';
import { localModelRegistry } from './local-models.service';
import { generateImages, createVideo, pollVideo, downloadVideo, generateSpeech, type ReferenceImage } from '../../../../../packages/local-models/src/media.mjs';
import { isAicostBaseUrl, isHeimaBaseUrl } from '../../../../../packages/local-models/src/relay-image-preset.mjs';
import { chatWithConnection, responsesWithConnection } from '../../../../../packages/local-models/src/connection.mjs';
import { resolveLocalAssetStorageConfig, readLocalAsset, writeLocalAssetResponse } from '../asset/local-asset-storage';
import { resolvePublicAssetBaseUrl } from '../asset/asset.publicBase';
import { getVendorTaskRefByTaskId } from '../task/vendor-task-refs.repo';
import { TaskResultSchema, type TaskRequestDto, type TaskResultDto } from '../task/task.schemas';
import { extractResponsesOutputText } from '../agents/agents-llm-protocol';
import type { SynthesizeSpeechInput, SynthesizeSpeechResult } from '../apiKey/audio-speech';

function record(value: unknown): Record<string, unknown> { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function string(value: unknown): string | undefined { return typeof value === 'string' && value.trim() ? value.trim() : undefined; }

async function references(c: AppContext, urls: readonly string[]): Promise<ReferenceImage[]> {
  const storage = resolveLocalAssetStorageConfig();
  const images: ReferenceImage[] = [];
  for (const [index, raw] of urls.entries()) {
    const url = new URL(raw, c.req.url);
    let response: Response;
    if (storage && url.pathname.startsWith('/assets/local/') && ['localhost','127.0.0.1','api'].includes(url.hostname)) {
      const value = await readLocalAsset({ config: storage, key: decodeURIComponent(url.pathname.slice('/assets/local/'.length)) });
      if (value.contentLength > 32 * 1024 * 1024) throw new AppError('本机参考图超过 32 MB，请先压缩');
      response = new Response(value.stream, { headers: { 'Content-Type': value.contentType } });
    } else {
      if (!['http:','https:','data:'].includes(url.protocol)) throw new AppError('参考图必须为已上传的图片地址或 data:image');
      response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
    }
    if (!response.ok) throw new AppError(`参考图读取失败（${response.status}）`, { status: 502 });
    const mime = response.headers.get('Content-Type')?.split(';')[0] || '';
    if (!['image/png','image/jpeg','image/webp'].includes(mime)) throw new AppError('参考图只支持 PNG、JPEG、WebP');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > 32 * 1024 * 1024) throw new AppError('本机参考图超过 32 MB，请先压缩');
    images.push({ name: `reference-${index + 1}.${mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1]}`, mime, bytes });
  }
  return images;
}

function videoId(snapshotId: string, upstreamId: string): string {
  return `localvideo.${snapshotId}.${Buffer.from(upstreamId).toString('base64url')}`;
}
function unpackVideoId(value: string): { snapshotId: string; upstreamId: string } {
  const parts = value.split('.');
  if (parts.length !== 3 || parts[0] !== 'localvideo' || !parts[1] || !parts[2]) throw new AppError('视频任务缺少明确的模型连接回执', { code: 'video_connection_receipt_missing' });
  const upstreamId = Buffer.from(parts[2], 'base64url').toString('utf8');
  if (!upstreamId) throw new AppError('上游视频任务 ID 无效');
  return { snapshotId: parts[1], upstreamId };
}

export async function runLocalConnectionTask(c: AppContext, userId: string, req: TaskRequestDto, options?: { forceTaskId?: string | null; referenceImages?: readonly string[]; maskUrl?: string | null }): Promise<TaskResultDto> {
  const extras: Record<string, unknown> = req.extras || {};
  const key = string(extras.modelKey) || string(extras.modelAlias);
  if (!key) throw new AppError('请明确选择自己的 API 连接', { code: 'model_connection_required' });
  const profile = await localModelRegistry(c).resolve(userId, key);
  const id = options?.forceTaskId || randomUUID();
  if (req.kind === 'chat' || req.kind === 'prompt_refine' || req.kind === 'image_to_prompt') {
    if (profile.kind !== 'text') throw new AppError('本次任务需要文字推理连接');
    const images = await references(c, options?.referenceImages || []);
    const content: unknown = images.length ? [{ type: 'text', text: req.prompt }, ...images.map(image => ({ type: 'image_url', image_url: { url: `data:${image.mime};base64,${Buffer.from(image.bytes).toString('base64')}` } }))] : req.prompt;
    const system = string(extras.systemPrompt);
    let response: Response;
    if (profile.protocol === 'responses') response = await responsesWithConnection(profile, { input: [{ role: 'user', content: images.length ? [{ type: 'input_text', text: req.prompt }, ...images.map(image => ({ type: 'input_image', image_url: `data:${image.mime};base64,${Buffer.from(image.bytes).toString('base64')}` }))] : req.prompt }], ...(system ? { instructions: system } : {}), stream: false }, fetch, c.req.raw.signal);
    else response = await chatWithConnection(profile, { messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content }], stream: false }, fetch, c.req.raw.signal);
    const raw = await response.json() as unknown;
    const choices = record(raw).choices;
    const text = profile.protocol === 'responses' ? extractResponsesOutputText(JSON.stringify(raw)) : string(record(Array.isArray(choices) ? record(choices[0]).message : null).content);
    if (!text) throw new AppError('模型未返回可用的正文', { status: 502, code: 'model_text_missing' });
    return TaskResultSchema.parse({ id, kind: req.kind, status: 'succeeded', assets: [], raw: { provider: 'user_api', model: profile.model, text, response: raw } });
  }
  const files = await references(c, options?.referenceImages || []);
  const size = string(extras.imageSize) || string(extras.size) || string(extras.aspectRatio) || (req.width && req.height ? `${req.width}x${req.height}` : undefined);
  if (req.kind === 'text_to_image' || req.kind === 'image_edit') {
    if (profile.kind !== 'image') throw new AppError('本次任务需要图片连接');
    if (req.kind === 'image_edit' && !files.length) throw new AppError('图片编辑缺少原始参考图');
    const mask = options?.maskUrl ? (await references(c, [options.maskUrl]))[0] : undefined;
    const result = await generateImages(profile, { prompt: req.prompt, size, quality: string(extras.quality), n: extras.n, references: files, mask }, fetch, c.req.raw.signal);
    return TaskResultSchema.parse({ id, kind: req.kind, status: 'succeeded', assets: result.assets, raw: { provider: 'user_api', model: profile.model, response: result.raw } });
  }
  if (req.kind === 'text_to_video' || req.kind === 'image_to_video') {
    if (profile.kind !== 'video') throw new AppError('本次任务需要视频连接');
    if (req.kind === 'image_to_video' && !files.length) throw new AppError('图生视频缺少原始参考图');
    if (profile.provider === 'autodl') {
      const { snapshotId, snapshot, target } = await submitH3Video(c, userId, profile, id, req, files, options?.referenceImages || []);
      const receipt = videoId(snapshotId, snapshot.taskId);
      return TaskResultSchema.parse({ id: receipt, kind: req.kind, status: snapshot.status === 'succeeded' ? 'running' : snapshot.status, assets: [], raw: { provider: 'autodl', upstreamTaskId: receipt, remoteTaskId: snapshot.taskId, connectionKey: key, target, response: snapshot.raw } });
    }
    const rawDuration = extras.duration ?? extras.seconds ?? extras.durationSeconds;
    const parsedDuration = typeof rawDuration === 'number' ? rawDuration : typeof rawDuration === 'string' && rawDuration.trim() ? Number(rawDuration.trim()) : NaN;
    const seconds = Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : undefined;
    const resolution = string(extras.resolution);
    const rawSize = string(extras.size);
    const sizeIsAspectRatio = Boolean(rawSize && /^\d+:\d+$/.test(rawSize));
    const aspectRatio = string(extras.aspectRatio) || string(extras.ratio) || (sizeIsAspectRatio ? rawSize : undefined);
    const videoSize = (!sizeIsAspectRatio ? rawSize : undefined) || (resolution && /^\d+x\d+$/.test(resolution) ? resolution : undefined) || (req.width && req.height ? `${req.width}x${req.height}` : undefined);
    const hasRelayVideoMode = Boolean(profile.meta?.videoRelay) || isHeimaBaseUrl(profile.baseUrl) || isAicostBaseUrl(profile.baseUrl) || Boolean(aspectRatio) || Boolean(resolution);
    if (profile.protocol === 'videos' && !videoSize && !hasRelayVideoMode) throw new AppError('OpenAI Videos 连接需要明确的像素尺寸或画幅比例（例如 16:9 / 720p），本次尚未提交', { code: 'video_pixel_size_required' });
    const snapshotId = await localModelRegistry(c).freezeVideo(userId, profile);
    const result = await createVideo(profile, { prompt: req.prompt, size: videoSize, aspectRatio, resolution, seconds, references: files }, fetch, c.req.raw.signal);
    const receipt = videoId(snapshotId, result.id);
    return TaskResultSchema.parse({ id: receipt, kind: req.kind, status: result.status === 'succeeded' ? 'running' : result.status, assets: [], raw: { provider: 'user_api', upstreamTaskId: receipt, remoteTaskId: result.id, connectionKey: key, response: result.raw } });
  }
  throw new AppError('当前接口层尚未支持此媒体操作，请使用已接通的生成或编辑协议', { code: 'media_operation_unsupported' });
}

export async function pollLocalConnectionTask(c: AppContext, userId: string, taskId: string, input?: { taskKind?: TaskRequestDto['kind'] | null }): Promise<TaskResultDto> {
  const stored = await getVendorTaskRefByTaskId(c.env.DB, userId, 'video', taskId);
  const receipt = unpackVideoId(stored?.pid || taskId);
  const profile = await localModelRegistry(c).resolveVideoSnapshot(userId, receipt.snapshotId);
  if (profile.provider === 'autodl') return pollH3Video(c, userId, profile, receipt.snapshotId, receipt.upstreamId, taskId, input?.taskKind || 'text_to_video');
  const result = await pollVideo(profile, receipt.upstreamId, fetch, c.req.raw.signal);
  const assets: Array<{type:'video';url:string}> = [];
  if (result.status === 'succeeded') {
    const storage = resolveLocalAssetStorageConfig();
    if (!storage) throw new AppError('本机媒体存储未配置');
    const key = `gen/video/${profile.id}/${createHash('sha256').update(receipt.upstreamId).digest('hex')}.mp4`;
    try { await writeLocalAssetResponse({ config: storage, key, response: await downloadVideo(profile, receipt.upstreamId, fetch, c.req.raw.signal, { downloadUrl: result.downloadUrl, fileId: result.fileId }), beforeCommit: async file => { if (!(await stat(file)).size) throw new AppError('视频接口未返回任何字节', { status: 502, code: 'video_content_empty' }); } }); }
    catch (error: unknown) { if (!(error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST')) throw error; }
    assets.push({ type: 'video', url: `${resolvePublicAssetBaseUrl(c)}/${key}` });
  }
  return TaskResultSchema.parse({ id: taskId, kind: input?.taskKind || 'text_to_video', status: result.status, assets, raw: { provider: 'user_api', remoteTaskId: receipt.upstreamId, upstreamTaskId: stored?.pid || taskId, response: result.raw } });
}

export async function synthesizeLocalSpeech(c: AppContext, userId: string, input: SynthesizeSpeechInput): Promise<SynthesizeSpeechResult> {
  if (!input.model) throw new AppError('请明确选择自己的语音连接');
  const profile = await localModelRegistry(c).resolve(userId, input.model);
  if (profile.kind !== 'audio') throw new AppError('请选择语音合成连接');
  if (!input.voiceId) throw new AppError('请填写服务商支持的音色 ID');
  if (input.emotion || input.soundEffects?.length) throw new AppError('当前 OpenAI Speech 协议不接收此情绪或音效参数');
  const response = await generateSpeech(profile, { input: input.text, voice: input.voiceId, ...(typeof input.speed === 'number' ? { speed: input.speed } : {}) }, fetch, c.req.raw.signal);
  const storage = resolveLocalAssetStorageConfig();
  if (!storage) throw new AppError('本机音频存储未配置');
  const key = `gen/audio/${profile.id}/${randomUUID()}.mp3`;
  const file = await writeLocalAssetResponse({ config: storage, key, response, beforeCommit: async temporary => { if (!(await stat(temporary)).size) throw new AppError('语音接口未返回任何字节', { status: 502, code: 'speech_content_empty' }); } });
  return { url: `${resolvePublicAssetBaseUrl(c)}/${key}`, key, bytes: (await stat(file)).size, durationSec: null, model: input.model, voiceId: input.voiceId, emotion: null };
}
