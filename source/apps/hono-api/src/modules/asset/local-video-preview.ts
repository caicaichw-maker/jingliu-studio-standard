import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, readFile, rm, stat, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import {z} from 'zod';
import {AppError} from '../../middleware/error';
import {readLocalAsset, writeLocalAssetResponse, type LocalAssetStorageConfig} from './local-asset-storage';
import {LOCAL_UPLOAD_MAX_BYTES} from './local-upload';

const run = promisify(execFile);
const probeSchema = z.object({
  streams: z.array(z.object({codec_type:z.string(), codec_name:z.string(), pix_fmt:z.string().optional(), width:z.number().optional(), height:z.number().optional()})),
  format: z.object({duration:z.string()}),
});
export type LocalVideoPreview = {url:string; converted:boolean};
const pending = new Map<string,Promise<LocalVideoPreview>>();

/** Only a user's own local uploads may be decoded. Never fetch a supplied URL. */
export function ownedVideoPreviewSource(sourceUrl:string, userId:string):{key:string;origin:string} {
  const url = new URL(sourceUrl);
  if (!['http:','https:'].includes(url.protocol) || !['localhost','127.0.0.1','[::1]'].includes(url.hostname)
    || url.username || url.password || url.search || url.hash) throw new AppError('预览只支持本机导入的视频',{status:400,code:'video_preview_source'});
  const prefix='/assets/local/';
  if (!url.pathname.startsWith(prefix)) throw new AppError('视频不在本机素材库',{status:400,code:'video_preview_source'});
  const key=decodeURIComponent(url.pathname.slice(prefix.length));
  if (!userId || !key.startsWith(`uploads/user/${userId}/`) || key.includes('\\')
    || key.split('/').some(part=>!part || part==='.' || part==='..')) throw new AppError('无权读取该原片',{status:403,code:'video_preview_owner'});
  return {key,origin:url.origin};
}

export async function prepareLocalVideoPreview(input:{config:LocalAssetStorageConfig;userId:string;sourceUrl:string}):Promise<LocalVideoPreview> {
  const source=ownedVideoPreviewSource(input.sourceUrl,input.userId);
  const asset=await readLocalAsset({config:input.config,key:source.key});
  if (!asset.contentType.startsWith('video/') || !asset.totalSize || asset.totalSize>LOCAL_UPLOAD_MAX_BYTES) {
    await asset.stream.cancel();
    throw new AppError('原片预览仅支持30MB以内的视频',{status:400,code:'video_preview_size'});
  }
  const bytes=new Uint8Array(await new Response(asset.stream).arrayBuffer());
  const hash=createHash('sha256').update(bytes).digest('hex');
  const ownerHash=createHash('sha256').update(input.userId).digest('hex').slice(0,20);
  const key=`previews/video/v1/${ownerHash}/${hash}.mp4`;
  const lock=`${input.config.rootDirectory}:${key}`;
  const existing=pending.get(lock);
  if (existing) return existing;
  if (pending.size>=3) throw new AppError('视频预览正在准备中，请稍后重试',{status:429,code:'video_preview_busy'});
  const operation=(async():Promise<LocalVideoPreview>=>{
    try {
      const cached=await readLocalAsset({config:input.config,key});
      await cached.stream.cancel();
      return {url:`${source.origin}/assets/local/${key}`,converted:true};
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code==='ENOENT')) throw error;
    }
    const dir=await mkdtemp(path.join(os.tmpdir(),'ming-video-preview-'));
    try {
      const original=path.join(dir,'source'), output=path.join(dir,'preview.mp4');
      await writeFile(original,bytes);
      const probe=await run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',original],{timeout:20000,maxBuffer:1024*1024});
      const media=probeSchema.parse(JSON.parse(probe.stdout));
      const video=media.streams.find(stream=>stream.codec_type==='video');
      const duration=Number(media.format.duration);
      if (!video?.width || !video.height) throw new Error('文件没有可解码的视频画面');
      if (!Number.isFinite(duration) || duration<=0 || duration>120) throw new Error('原片时长需在120秒以内');
      if (source.key.toLowerCase().endsWith('.mp4') && video.codec_name==='h264' && video.pix_fmt==='yuv420p'
        && media.streams.filter(stream=>stream.codec_type==='audio').every(stream=>stream.codec_name==='aac')) return {url:input.sourceUrl,converted:false};
      console.info('[local-video-preview] converting',{sourceKey:source.key,codec:video.codec_name,width:video.width,height:video.height,duration,previewKey:key});
      await run('ffmpeg',['-nostdin','-v','error','-threads','2','-filter_threads','1','-i',original,
        '-map','0:v:0','-map','0:a:0?','-vf',"scale=w='min(1080,iw)':h='min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1",
        '-c:v','libx264','-threads','2','-preset','fast','-crf','22','-pix_fmt','yuv420p','-r','30',
        '-c:a','aac','-b:a','128k','-movflags','+faststart',output],{timeout:180000,maxBuffer:2*1024*1024});
      const size=(await stat(output)).size;
      if (!size || size>128*1024*1024) throw new Error('预览文件大小超出限制');
      await writeLocalAssetResponse({config:input.config,key,response:new Response(new Uint8Array(await readFile(output)))});
      console.info('[local-video-preview] ready',{sourceKey:source.key,previewKey:key,size});
      return {url:`${source.origin}/assets/local/${key}`,converted:true};
    } finally {await rm(dir,{recursive:true,force:true});}
  })();
  pending.set(lock,operation);
  try {return await operation;} finally {pending.delete(lock);}
}
