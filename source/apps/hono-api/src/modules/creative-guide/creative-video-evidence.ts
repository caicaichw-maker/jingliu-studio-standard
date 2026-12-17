import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {replicaSourceAspect} from '../../../../../packages/schemas/compact-canvas-plan';
import {AppError} from '../../middleware/error';
import {readVideoFrameTimes,groupVideoCutCandidates,videoFrameSheets} from './creative-video-frames';
import {creativeMediaTool} from './creative-media-tools';

const run=promisify(execFile);
async function removeEvidenceDirectory(dir:string,prefix:string):Promise<void>{
 const absolute=path.resolve(dir),temporary=path.resolve(os.tmpdir());
 if(path.dirname(absolute)!==temporary||!path.basename(absolute).startsWith(prefix))throw new Error('Invalid media evidence temporary directory');
 await rm(absolute,{recursive:true,force:true});
}
type VideoDimensions={width?:number;height?:number;tags?:{rotate?:string};side_data_list?:{rotation?:number}[]};
function displayedDimensions(stream:VideoDimensions|undefined):{width:number;height:number}{
 const rotation=Number(stream?.side_data_list?.find(d=>typeof d.rotation==='number')?.rotation??stream?.tags?.rotate??0),swap=Math.abs(rotation)%180===90;
 return {width:Number(swap?stream?.height:stream?.width),height:Number(swap?stream?.width:stream?.height)};
}

export type CreativeMediaPart={type:'text';text:string}|{type:'image_url';image_url:{url:string}}|{type:'input_audio';input_audio:{data:string;format:'wav'}};
export type CreativeAudioTransport='source'|'speech-16k-mono';
/** Explicit Chat transport: timed frames plus the actual audio track, never an unsupported video_url field. */
export async function prepareCreativeVideoEvidence(dataUrl:string):Promise<CreativeMediaPart[]> {
 return (await prepareCreativeVideoPackage(dataUrl)).parts;
}
export async function prepareCreativeVideoPackage(dataUrl:string,audioTransport:CreativeAudioTransport='source'):Promise<{parts:CreativeMediaPart[];duration:number;width:number;height:number;frameDuration:number;audio:{present:boolean;format:'wav';channels:number|null;sampleRate:number|null;transport:CreativeAudioTransport;inputChannels:number|null;inputSampleRate:number|null}}> {
 const match=/^data:video\/(mp4|webm|quicktime);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
 if(!match)throw new AppError('原片编码不合法',{status:400,code:'creative_video_encoding_invalid'});
 const dir=await mkdtemp(path.join(os.tmpdir(),'ming-video-evidence-'));
 try{
  const extensions:Record<string,string>={mp4:'mp4',webm:'webm',quicktime:'mov'};
  const file=path.join(dir,'source.'+extensions[match[1]]);await writeFile(file,Buffer.from(match[2],'base64'));
  const probe=await run(await creativeMediaTool('ffprobe'),['-v','error','-show_entries','format=duration:stream=codec_type,codec_name,duration,width,height,avg_frame_rate,nb_frames,channels,sample_rate:stream_tags=rotate:stream_side_data=rotation','-of','json',file],{timeout:30000,maxBuffer:1024*1024,windowsHide:true});
  const metadata=JSON.parse(probe.stdout) as {format?:{duration?:string};streams?:{codec_type?:string;duration?:string;width?:number;height?:number;avg_frame_rate?:string;nb_frames?:string;channels?:number;sample_rate?:string;tags?:{rotate?:string};side_data_list?:{rotation?:number}[]}[]};
  const video=metadata.streams?.find(s=>s.codec_type==='video'),duration=Number(video?.duration??metadata.format?.duration);
  if(!Number.isFinite(duration)||duration<=0||duration>120)throw new AppError('复刻原片需为120秒以内的有效视频，请拆分长片后导入',{status:400,code:'creative_video_duration_invalid'});
  const hasAudio=metadata.streams?.some(s=>s.codec_type==='audio');
  const audioStream=metadata.streams?.find(s=>s.codec_type==='audio'),audio={present:Boolean(hasAudio),format:'wav' as const,channels:audioStream?.channels??null,sampleRate:audioStream?.sample_rate?Number(audioStream.sample_rate):null,transport:audioTransport,inputChannels:hasAudio?(audioTransport==='speech-16k-mono'?1:audioStream?.channels??null):null,inputSampleRate:hasAudio?(audioTransport==='speech-16k-mono'?16000:audioStream?.sample_rate?Number(audioStream.sample_rate):null):null};
  const dimensions=displayedDimensions(video),scale=dimensions.width>=dimensions.height?'scale=-2:540':'scale=540:-2';
  const sourceFrames=Number(video?.nb_frames),tailSelect=Number.isInteger(sourceFrames)&&sourceFrames>0?`select='eq(n,${sourceFrames-1})',`:'';
  const decoded=await run(await creativeMediaTool('ffmpeg'),['-nostdin','-v','info','-i',file,'-filter_complex',
   `[0:v]split=3[proxy][cuts][tail];[proxy]fps=4,${scale},showinfo@proxy[p];[cuts]select='eq(n,0)+gt(scene,0.10)',${scale},showinfo@cuts[c];[tail]${tailSelect}${scale},showinfo@tail[t]`,
   '-map','[p]','-q:v','3',path.join(dir,'frame-%04d.jpg'),'-map','[c]','-fps_mode','passthrough','-q:v','3',path.join(dir,'cut-%04d.jpg'),
   '-map','[t]','-fps_mode','passthrough','-update','1','-q:v','3',path.join(dir,'tail.jpg'),
   ...(hasAudio?['-map','0:a:0','-vn',...(audioTransport==='speech-16k-mono'?['-ac','1','-ar','16000']:[]),'-c:a','pcm_s16le',path.join(dir,'source.wav')]:[])],
   {timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});
  const frames=(await readdir(dir)).filter(n=>/^frame-\d+\.jpg$/.test(n)).sort();if(!frames.length)throw new Error('原片未能提取有效画面');
  const times=readVideoFrameTimes(decoded.stderr,'showinfo@proxy'),cutTimes=readVideoFrameTimes(decoded.stderr,'showinfo@cuts');
  const cuts=(await readdir(dir)).filter(n=>/^cut-\d+\.jpg$/.test(n)).sort();
  if(times.length!==frames.length||cutTimes.length!==cuts.length)throw new Error('原片证据时间戳与抽帧数量不一致');
  const groups=groupVideoCutCandidates(cutTimes),tailTimes=readVideoFrameTimes(decoded.stderr,'showinfo@tail');if(!tailTimes.length)throw new Error('原片实际末帧未能读取');
  if(!(await readFile(path.join(dir,'tail.jpg'))).length)throw new Error('原片实际末帧为空');
  const combined=[...frames.map((name,i)=>({time:times[i],file:path.join(dir,name),candidate:false})),
   ...cuts.map((name,i)=>({time:cutTimes[i],file:path.join(dir,name),candidate:cutTimes[i]>0.001})),{time:tailTimes[tailTimes.length-1],file:path.join(dir,'tail.jpg'),candidate:false}].sort((a,b)=>a.time-b.time);
  const uniqueEvidence=new Map<number,typeof combined[number]>();
  for(const frame of combined){const key=Math.round(frame.time*1e6);if(frame.candidate||!uniqueEvidence.has(key))uniqueEvidence.set(key,frame);}
  const evidence=[...uniqueEvidence.values()].sort((a,b)=>a.time-b.time);
  const subtitleFrames=frames.flatMap((name,i)=>i%2===0?[{time:times[i],file:path.join(dir,name),candidate:false}]:[]);
  const parts:CreativeMediaPart[]=[{type:'text',text:`原片实测时长 ${duration.toFixed(3)} 秒。以下总览按从左到右、从上到下排列，包含全部4fps采样及阈值0.10的切镜候选画面，每帧标注实际时间。切镜候选组（最早时间为锚点）：${JSON.stringify(groups)}。候选不是确认硬切，请结合前后动作判断；0.25秒采样间隔内的快速动作不能精确断言。音轨只依据实际附带音频分析，无法听清就说明未知。`}];
  if(hasAudio){
   parts.push({type:'text',text:`原片音轨实际存在，已将同一次解码导出的完整PCM WAV作为下一项input_audio附上；原声道${audio.channels}、采样率${audio.sampleRate}Hz；实际API输入为${audio.inputChannels}声道/${audio.inputSampleRate}Hz，预先声明的传输方案${audioTransport}，不是音轨内容替换或第二次理解。references为空只代表没有额外替换资料，不代表缺少原视频或音轨。请实际听取全部对白，字幕仅校词；如所选API连接未向模型提供可读音频，明确说明连接输入不可用，不要把事实改写为原片无音轨或宿主未附音轨。`},{type:'input_audio',input_audio:{data:(await readFile(path.join(dir,'source.wav'))).toString('base64'),format:'wav'}});
  }else parts.push({type:'text',text:'ffprobe确认原片没有音轨。'});
  for(const [i,sheet] of (await videoFrameSheets(evidence)).entries())parts.push({type:'text',text:`完整画面证据总览 ${i+1}`},{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+sheet.toString('base64')}});
  parts.push({type:'text',text:`证据数量核对：4fps代理帧${frames.length}张，阈值命中帧（含首帧）${cuts.length}张，去重后视觉帧${evidence.length}张，2fps全屏字幕样本${subtitleFrames.length}张。以下字幕总览由本次代理帧派生，保留全画面与短边360像素，不另行解码。字幕只校正真实声音，包装/价格/水印和对白分别记录，不把所有可见文字都读出来。候选组是0.08秒相邻命中的技术分组，每一命中均有画面；是否同一次物理转场仍须根据画面判断，组内若存在两个独立跳变不得合并。无候选不能证明逐帧没有硬切。`});
  for(const [i,sheet] of (await videoFrameSheets(subtitleFrames,{shortEdge:360,columns:4,rows:2})).entries())parts.push({type:'text',text:`全屏字幕证据总览 ${i+1}`},{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+sheet.toString('base64')}});
  parts.push({type:'text',text:`实际末帧来自同一次完整解码的最后视频帧，时间${tailTimes[tailTimes.length-1].toFixed(6)}秒；已包含在视觉总览中，不把最后一个4fps采样时刻到视频结尾都当成未知，也不添加新剧情。`});
  const rate=video?.avg_frame_rate?.split('/').map(Number),fps=rate&&rate.length===2?rate[0]/rate[1]:0;
  return {parts,duration,...displayedDimensions(video),frameDuration:Number.isFinite(fps)&&fps>0?1/fps:0,audio};
 }finally{await removeEvidenceDirectory(dir,'ming-video-evidence-');}
}

/** Reads only the source stream dimensions; does not decode frames/audio or call a model. */
export async function probeCreativeVideoAspect(dataUrl:string):Promise<string>{
 const encoded=/^data:video\/(mp4|webm|quicktime);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
 if(!encoded)throw new AppError('原片编码不合法',{status:400,code:'creative_video_encoding_invalid'});
 const dir=await mkdtemp(path.join(os.tmpdir(),'ming-video-size-'));
 try{const file=path.join(dir,'source.media');await writeFile(file,Buffer.from(encoded[2],'base64'));
  const result=await run(await creativeMediaTool('ffprobe'),['-v','error','-select_streams','v:0','-show_entries','stream=width,height:stream_tags=rotate:stream_side_data=rotation','-of','json',file],{timeout:30000,maxBuffer:1024*1024,windowsHide:true});
  const value=JSON.parse(result.stdout) as {streams?:{width?:number;height?:number;tags?:{rotate?:string};side_data_list?:{rotation?:number}[]}[]};
  const dimensions=displayedDimensions(value.streams?.[0]);return replicaSourceAspect(dimensions.width,dimensions.height);
 }finally{await removeEvidenceDirectory(dir,'ming-video-size-');}
}
