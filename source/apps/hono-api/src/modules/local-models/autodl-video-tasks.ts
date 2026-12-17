import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { z } from 'zod';
import type { AppContext } from '../../types';
import { AppError } from '../../middleware/error';
import type { ModelProfile } from '../../../../../packages/local-models/src/registry.mjs';
import type { ReferenceImage } from '../../../../../packages/local-models/src/media.mjs';
import { AutoDLClientError, submitAutoDLWorkflow, queryAutoDLWorkflow } from '../../../../../packages/local-models/src/autodl-client.mjs';
import { buildH3WorkflowBody, decodeH3Artifacts } from '../../../../../packages/local-models/src/autodl-h3-workflow.mjs';
import { resolveH3WorkflowConfig } from '../../../../../packages/local-models/src/h3-workflow-config.mjs';
import { H3AudioReferencesSchema, readH3AudioReference } from './h3-audio-references';
import { VideoCanvasScopeSchema } from '../../../../../packages/schemas/video-generation';
import { assertVideoCanvasAccess, mutateVideoCanvas } from '../task/video-canvas-target';
import { createAssetRow } from '../asset/asset.repo';
import { resolveLocalAssetStorageConfig, resolveLocalAssetFilePath, writeLocalAssetResponse } from '../asset/local-asset-storage';
import { resolvePublicAssetBaseUrl } from '../asset/asset.publicBase';
import { TaskResultSchema, type TaskRequestDto, type TaskResultDto } from '../task/task.schemas';
import { localModelRegistry } from './local-models.service';
import { projectApiVideoResult } from '../task/api-video-result-projection';

const TargetSchema = VideoCanvasScopeSchema.extend({ nodeId: z.string().min(1) });
const SubmissionSchema = z.object({ target: TargetSchema, prompt: z.string(), requestId: z.string(), duration: z.number(), ratio: z.string(), resolution: z.string(), referenceUrls: z.array(z.string()), referenceHashes: z.array(z.string()) });
function record(value: unknown): Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }

export async function submitH3Video(c: AppContext, owner: string, profile: ModelProfile, requestId: string, req: TaskRequestDto, images: ReferenceImage[], referenceUrls: readonly string[]) {
  const extras = record(req.extras), context = record(extras.generationContext);
  const target = TargetSchema.parse({ projectId: context.projectId, nodeId: context.nodeId, kind: context.chapterId ? 'chapter' : 'flow', canvasId: context.chapterId || context.flowId });
  await assertVideoCanvasAccess(c, owner, target);
  if (profile.provider !== 'autodl' || profile.protocol !== 'autodl-comfyui') throw new AppError('请选择已配置的 AutoDL H3 工作流');
  const workflow = resolveH3WorkflowConfig(profile);
  if (extras.firstFrameUrl || extras.lastFrameUrl || extras.firstFrameAssetId || extras.lastFrameAssetId || extras.upstreamVideoUrl || extras.referenceVideos) throw new AppError('此 H3 多图工作流不支持首尾帧或视频参考；本次未提交');
  const audioReferences = H3AudioReferencesSchema.parse(extras.referenceAudios ?? []);
  if (audioReferences.length > workflow.maxAudios) throw new AppError(`所选工作流最多接受 ${workflow.maxAudios} 段音频参考，本次未提交`);
  const audios = await Promise.all(audioReferences.map(reference => readH3AudioReference(c, reference.url)));
  const duration = Number(extras.durationSeconds ?? extras.duration ?? extras.seconds);
  const ratio = String(extras.aspectRatio || '');
  const resolution = String(extras.resolution || '');
  const body = buildH3WorkflowBody({ prompt: req.prompt, duration, ratio, resolution, references: images.map(image => `data:${image.mime};base64,${Buffer.from(image.bytes).toString('base64')}`), audios: audios.map(audio => audio.dataUrl), ...(extras.seed === undefined ? {} : { seed: Number(extras.seed) }) }, workflow);
  const submission = { target, prompt: req.prompt, requestId, duration, ratio, resolution, referenceUrls: [...referenceUrls], referenceHashes: images.map(image => createHash('sha256').update(image.bytes).digest('hex')), ...(audioReferences.length ? { audioReferences, audioHashes: audios.map(audio => audio.contentHash) } : {}), workflowId: profile.model, workflowConfig: workflow };
  const registry = localModelRegistry(c);
  const { snapshotId, fresh } = await registry.reserveVideoSubmission(owner, profile, submission);
  if (!fresh) {
    const frozen = await registry.resolveVideoSnapshot(owner, snapshotId);
    const observed = record(frozen.meta?.videoObservation);
    if (typeof observed.taskId === 'string' && observed.taskId) {
      const snapshot = await queryAutoDLWorkflow({ token: frozen.apiKey, timeoutMs: frozen.timeoutMs }, observed.taskId, fetch, c.req.raw.signal);
      return { snapshotId, snapshot, target };
    }
    throw new AppError(`此前请求 ${requestId} 已进入提交阶段但没有可靠回执，请核对 AutoDL 任务记录；未自动重发`, { status: 409, code: 'autodl_submission_uncertain', details: { requestId, snapshotId } });
  }
  let acceptedTaskId: string | undefined;
  try {
    const snapshot = await submitAutoDLWorkflow({ token: profile.apiKey, timeoutMs: profile.timeoutMs }, { workflowId: profile.model, requestId, body }, fetch, c.req.raw.signal);
    acceptedTaskId = snapshot.taskId;
    await localModelRegistry(c).recordVideoObservation(owner, snapshotId, { ...snapshot, snapshotId, requestId, observedAt: new Date().toISOString() });
    return { snapshotId, snapshot, target };
  } catch (error: unknown) {
    const details = { ...(error instanceof AutoDLClientError ? error.details : {}), ...(acceptedTaskId ? { taskId: acceptedTaskId } : {}) };
    await localModelRegistry(c).recordVideoObservation(owner, snapshotId, { snapshotId, requestId, ...details, submissionUncertain: error instanceof AutoDLClientError && error.submissionUncertain, error: error instanceof Error ? error.message : String(error) });
    throw new AppError(`${error instanceof Error ? error.message : String(error)}（本地请求 ${requestId}）`, { status: error instanceof AutoDLClientError ? error.status : 502, code: error instanceof AutoDLClientError ? error.code : 'autodl_submission_failed', details: { snapshotId, requestId, ...details } });
  }
}

/** Success is first journaled, then every artifact is downloaded without a postprocessing gate. */
export async function pollH3Video(c: AppContext, owner: string, profile: ModelProfile, snapshotId: string, remoteId: string, taskId: string, kind: TaskRequestDto['kind']): Promise<TaskResultDto> {
  const registry = localModelRegistry(c);
  const submission = SubmissionSchema.parse(profile.meta?.videoSubmission);
  const previous = record(profile.meta?.videoObservation);
  const snapshot = previous.status === 'succeeded' && previous.taskId === remoteId && Array.isArray(previous.results)
    ? { taskId: remoteId, status: 'succeeded' as const, results: previous.results as unknown[], raw: record(previous.raw) }
    : await queryAutoDLWorkflow({ token: profile.apiKey, timeoutMs: profile.timeoutMs }, remoteId, fetch, c.req.raw.signal);
  await registry.recordVideoObservation(owner, snapshotId, { ...snapshot, observedAt: new Date().toISOString() });
  const assets: TaskResultDto['assets'] = [], warnings: string[] = [], errors: string[] = [];
  if (snapshot.status === 'succeeded') {
    const storage = resolveLocalAssetStorageConfig();
    if (!storage) throw new AppError('H3 已产出视频但本机存储未配置，来源结果已保留；请修复后查询原任务', { code: 'autodl_storage_unavailable' });
    if (!snapshot.results.length) decodeH3Artifacts(snapshot.results);
    for (const [index, result] of snapshot.results.entries()) {
      try {
        const artifact = { ...decodeH3Artifacts([result])[0], index };
        const key = `autodl/${snapshotId}/${createHash('sha256').update(`${remoteId}:${artifact.index}:${artifact.sourceUrl}`).digest('hex')}.${artifact.extension}`;
        const file = resolveLocalAssetFilePath(storage, key);
        try { await stat(file); }
        catch (error: unknown) {
          if (!(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')) throw error;
          // No API credentials are forwarded to the artifact/CDN origin.
          const response = await fetch(artifact.sourceUrl, { signal: AbortSignal.timeout(120000), redirect: 'follow' });
          if (!response.ok) throw new Error(`产物下载返回 ${response.status}`);
          try { await writeLocalAssetResponse({ config: storage, key, response }); }
          catch (writeError: unknown) { if (!(writeError && typeof writeError === 'object' && 'code' in writeError && writeError.code === 'EEXIST')) throw writeError; }
        }
        const url = `${resolvePublicAssetBaseUrl(c)}/${key}`;
        const bytes = await readFile(file);
        const usableVideo = artifact.type !== 'video' || bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp';
        // Keep unexpected bytes as a file artifact; never publish JSON as a video.
        const type = usableVideo ? artifact.type : 'file';
        if (!usableVideo) warnings.push(`第 ${artifact.index + 1} 个产物字节不是可识别的 MP4，已保留原文件`);
        let targetValid = true;
        try { await assertVideoCanvasAccess(c, owner, submission.target); }
        catch { targetValid = false; }
        const tag = `"autodlArtifact":"${snapshotId}:${artifact.index}"`;
        let asset = await c.env.DB.assets.findFirst({ where: { owner_id: owner, data: { contains: tag } } });
        if (!asset) asset = await createAssetRow(c.env.DB, owner, { name: `H3 视频 ${remoteId.slice(0, 8)} · ${artifact.index + 1}`, projectId: targetValid ? submission.target.projectId : null, data: { kind: type, url, ...(type === 'video' ? { videoUrl: url } : {}), source: 'autodl', sourceUrl: artifact.sourceUrl, taskId, autodlArtifact: `${snapshotId}:${artifact.index}`, target: submission.target } }, new Date().toISOString());
        assets.push({ type, url, assetId: asset.id, fileName: `${artifact.index + 1}.${artifact.extension}` });

      } catch (error: unknown) { errors.push(`第 ${index + 1} 个产物：${error instanceof Error ? error.message : String(error)}`); }
    }
  }
  for (const asset of assets.filter(item => item.type === 'video' && item.assetId)) {
    try {
      await mutateVideoCanvas(c, owner, submission.target, submission.target.nodeId, graph => {
        const result = projectApiVideoResult(graph, { nodeId: submission.target.nodeId, assetId: asset.assetId!, url: asset.url, originalPrompt: submission.prompt, taskId, complete: errors.length === 0 });
        if (result.warning) warnings.push(result.warning);
        return result.graph;
      });
    } catch (error: unknown) { warnings.push(`H3 产物已保存，原集回填未完成：${error instanceof Error ? error.message : String(error)}`); }
  }
  await registry.recordVideoObservation(owner, snapshotId, { ...snapshot, savedAssets: assets, warnings, downloadErrors: errors, observedAt: new Date().toISOString() });
  return TaskResultSchema.parse({ id: taskId, kind, status: errors.length ? 'running' : snapshot.status, assets, raw: { provider: 'autodl', workflowId: profile.model, remoteTaskId: remoteId, upstreamTaskId: taskId, target: submission.target, response: snapshot.raw, warnings, downloadErrors: errors, ...(snapshot.status === 'failed' ? { error: 'AutoDL 工作流执行失败，请查看原任务响应' } : {}) } });
}
