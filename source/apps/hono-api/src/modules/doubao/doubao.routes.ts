import { Hono } from 'hono';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile,stat } from 'node:fs/promises';
import { z } from 'zod';
import type { AppContext, AppEnv } from '../../types';
import { AppError } from '../../middleware/error';
import { authMiddleware } from '../../middleware/auth';
import { LOCAL_OWNER_ID } from '../auth/local-identity';
import { DesktopVideoTargetSchema, fromDesktopVideoTarget } from '../../../../../packages/schemas/video-generation';
import { assertVideoCanvasAccess, mutateVideoCanvas } from '../task/video-canvas-target';
import { projectDoubaoVideoResult } from './doubao-result-projection';
import { createAssetRow } from '../asset/asset.repo';
import { findLocalAssetFile, resolveLocalAssetStorageConfig, writeLocalAssetBytes } from '../asset/local-asset-storage';
import { resolvePublicAssetBaseUrl } from '../asset/asset.publicBase';
import { buildDoubaoSubmissionText } from './doubao-submission-text';

export const doubaoRouter = new Hono<AppEnv>();
const targetSchema = DesktopVideoTargetSchema.extend({ projectId: z.string().uuid() });
const enqueueSchema = z.object({
  target: targetSchema, title: z.string().min(1).max(100), text: z.string().min(1).max(30000),
  accountId: z.string().uuid().optional(), autoAssign: z.boolean().optional(), model: z.string().min(1).max(100),
  duration: z.number().int().min(1).max(15), ratio: z.enum(['16:9','9:16','1:1','4:3','3:4']),
  images: z.array(z.object({ name: z.string().min(1).max(1000), type: z.literal('reference'), url: z.string().url() })).max(10),
  videos:z.array(z.object({name:z.string().min(1).max(1000),url:z.string().url()})).max(3).optional(),
  referenceMentions:z.array(z.object({token:z.string().min(1).max(300),url:z.string().url()})).max(500).optional(),
  inlinePrompt:z.string().max(30000).optional(),
  mode:z.enum(['canvas','chat']).optional(),
}).refine(input => input.autoAssign === true ? input.accountId === undefined : input.accountId !== undefined, { message: '请选择自动分配或指定一个账号，不能同时指定两种方式', path: ['accountId'] });
function secret(c: AppContext): string {
  const value = String(c.env.MING_DOUBAO_TOKEN || process.env.MING_DOUBAO_TOKEN || '');
  if (value.length < 32) throw new AppError('豆包桌面通道未配置', { status: 503, code: 'doubao_not_configured' });
  return value;
}
function record(value: unknown): Record<string, unknown> { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
async function control(c: AppContext, route: string, body?: unknown): Promise<Response> {
  const base = String(c.env.MING_DOUBAO_URL || process.env.MING_DOUBAO_URL || '');
  if (!base) throw new AppError('豆包桌面通道地址未配置', { status: 503, code: 'doubao_not_configured' });
  let response: Response;
  try { response = await fetch(`${base}${route}`, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${secret(c)}`, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(35000) }); }
  catch { throw new AppError('豆包桌面通道未连接，请使用 miimTV 启动入口启动桌面通道', { status: 503, code: 'doubao_desktop_offline' }); }
  return new Response(response.body, { status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

// The desktop host returns actual bytes with its private service credential. Browser sessions cannot call this route.
doubaoRouter.post('/result', async c => {
  const actual = c.req.header('Authorization')?.replace(/^Bearer /, '') || '';
  const expected = secret(c);
  if (actual.length !== expected.length || !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))) return c.json({ error: 'Unauthorized' }, 401);
  const receipt = z.object({target:targetSchema, ext:z.enum(['.mp4','.webm']), source:z.object({transferId:z.string().uuid()}).passthrough()});
  const input = z.union([receipt.extend({sharedMedia:z.string().regex(/^[a-f0-9]{64}\.(mp4|webm)$/)}).strict(),receipt.extend({base64:z.string().max(57_000_000)})]).parse(await c.req.json());
  c.set('userId', LOCAL_OWNER_ID); c.set('auth', { sub: LOCAL_OWNER_ID, role: 'admin' });
  const target = fromDesktopVideoTarget(input.target);
  let targetValid = false, targetError = '';
  try { await assertVideoCanvasAccess(c, LOCAL_OWNER_ID, target); targetValid = true; }
  catch (error: unknown) { targetError = error instanceof Error ? error.message : String(error); }
  const projectId = targetValid ? target.projectId : null;
  const storage = resolveLocalAssetStorageConfig();
  if (!storage) throw new AppError('本机素材存储未配置', { status: 503 });
  let bytes:Buffer;
  if('sharedMedia' in input){
    const file=await findLocalAssetFile(storage,'jingliu/'+input.sharedMedia);
    if((await stat(file)).size>40*1024*1024)throw new AppError('视频超过40MB');
    bytes=await readFile(file);
    if(createHash('sha256').update(bytes).digest('hex')+input.ext!==input.sharedMedia)throw new AppError('共享视频校验失败');
  }else bytes=Buffer.from(input.base64,'base64');
  if (!bytes.length || bytes.length > 40 * 1024 * 1024) throw new AppError('视频为空或超过 40 MB');
  const valid = input.ext === '.mp4' ? bytes.toString('ascii', 4, 8) === 'ftyp' : bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  if (!valid) throw new AppError('视频字节与文件格式不一致');
  const key = 'sharedMedia' in input?'jingliu/'+input.sharedMedia:`doubao/${input.source.transferId}-${createHash('sha256').update(bytes).digest('hex').slice(0,16)}${input.ext}`;
  try { if(!('sharedMedia' in input))await writeLocalAssetBytes({ config: storage, key, bytes }); }
  catch (error: unknown) { if (!(error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST')) throw error; }
  const url = `${resolvePublicAssetBaseUrl(c)}/${key}`;
  const receiptTag = `"transferId":"${input.source.transferId}"`;
  const urlTag = JSON.stringify({ url }).slice(1, -1);
  let asset = await c.env.DB.assets.findFirst({ where: { owner_id: LOCAL_OWNER_ID, AND: [{ data: { contains: receiptTag } }, { data: { contains: urlTag } }] } });
  if (!asset) {
    const created = await createAssetRow(c.env.DB, LOCAL_OWNER_ID, { name: `豆包视频 ${input.source.transferId.slice(0,8)}`, projectId, data: { kind: 'video', url, videoUrl: url, source: 'doubao', transferId: input.source.transferId } }, new Date().toISOString());
    asset = created;
  }
  let warning = '';
  try {
    if (!targetValid) throw new Error(targetError || '原画布已移除或目标发生变化');
    await mutateVideoCanvas(c, LOCAL_OWNER_ID, target, target.nodeId, current => {
      const result = projectDoubaoVideoResult(current, { nodeId: target.nodeId, assetId: asset.id, url, originalPrompt: record(input.source.sourceSnapshot).prompt, transferId: input.source.transferId });
      warning = result.warning;
      return result.graph;
    });
  } catch (error: unknown) { warning = `视频已保存到素材库，节点回填未完成：${error instanceof Error ? error.message : String(error)}`; }
  return c.json({ url, assetId: asset.id, warning });
});

doubaoRouter.use('*', authMiddleware);
doubaoRouter.get('/status', c => control(c, '/status'));
doubaoRouter.get('/canvas-workbench/status', c => {
  const { projectId, episodeId } = c.req.query();
  if (projectId === undefined && episodeId === undefined) return control(c, '/canvas-workbench/status');
  if (!projectId || !episodeId) return c.json({ error: '请同时指定项目和分集' }, 400);
  return control(c, '/canvas-workbench/status?' + new URLSearchParams({ projectId, episodeId }));
});
doubaoRouter.post('/canvas-workbench/enqueue',async c=>{
  const parsed=enqueueSchema.safeParse(await c.req.json());
  if(!parsed.success)return c.json({error:'请核对独立画布任务参数',issues:parsed.error.issues},400);
  const input=parsed.data;
  if(input.model!=='Seedance 2.0 Fast'||input.duration<4)throw new AppError('独立豆包画布仅支持Fast、4–15秒');
  await assertVideoCanvasAccess(c,c.get('userId')||'',fromDesktopVideoTarget(input.target));
  const text=buildDoubaoSubmissionText(input.inlinePrompt??input.text,input.images,input.referenceMentions,input.inlinePrompt!==undefined);
  if(text.length>30000)throw new AppError('附带参考图说明后提示词超过 30000 字，请精简正文后重试');
  return control(c,'/canvas-workbench/enqueue',{...input,text,sourceSnapshot:{prompt:input.text,submissionText:text,referenceImages:input.images,...(input.videos?.length?{referenceVideos:input.videos}:{}),target:input.target,createdAt:new Date().toISOString()}});
});
for(const operation of ['cancel','recover'])doubaoRouter.post(`/canvas-workbench/${operation}`,async c=>{
  const input=z.object({id:z.string().uuid(),target:targetSchema}).parse(await c.req.json());
  await assertVideoCanvasAccess(c,c.get('userId')||'',fromDesktopVideoTarget(input.target));
  const response=await control(c,'/canvas-workbench/status');const status=record(await response.json());
  const tasks=Array.isArray(status.tasks)?status.tasks:[];
  if(!tasks.some(t=>{const item=record(t),target=record(item.target);return item.id===input.id&&['projectId','episodeId','shotId'].every(k=>target[k]===input.target[k as keyof typeof input.target]);}))throw new AppError('原任务与目标画布不匹配');
  return control(c,`/canvas-workbench/${operation}`,input);
});
doubaoRouter.post('/enqueue', async c => {
  const parsed = enqueueSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: '请填写账号、提示词、时长、画幅及目标画布', issues: parsed.error.issues }, 400);
  const input = parsed.data;
  if(input.videos?.length)throw new AppError('参考视频请使用豆包画布通道');
  await assertVideoCanvasAccess(c, c.get('userId') || '', fromDesktopVideoTarget(input.target));
  const submissionText = buildDoubaoSubmissionText(input.inlinePrompt??input.text, input.images,input.referenceMentions,input.inlinePrompt!==undefined);
  if (submissionText.length > 30000) throw new AppError('附带参考图说明后提示词超过 30000 字，请精简正文后重试');
  return control(c, '/enqueue', { ...input, text: submissionText, automatic: true, resultMode: 'local-parser', submissionMode: 'video', videoSettings: { duration: input.duration, ratio: input.ratio }, sourceSnapshot: { prompt: input.text, submissionText, referenceImages: input.images, target: input.target, createdAt: new Date().toISOString() } });
});
doubaoRouter.post('/allow-retry', async c => {
  const parsed = z.object({ id: z.string().uuid(), target: targetSchema, confirmedNotGenerated: z.literal(true) }).safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: '请明确确认原任务未生成，并提供原分镜回执' }, 400);
  const input = parsed.data;
  await assertVideoCanvasAccess(c, c.get('userId') || '', fromDesktopVideoTarget(input.target));
  return control(c, '/allow-retry', input);
});
for (const operation of ['accounts','open','confirm','archive','cancel','reassign','retry','show-manager']) {
  doubaoRouter.post(`/${operation}`, async c => control(c, `/${operation}`, await c.req.json()));
}
