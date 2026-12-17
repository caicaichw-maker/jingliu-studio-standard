import {readFile} from 'node:fs/promises';
/** Existing local video only. Uploads through the documented asset form, never a generation call. */
export async function existingVideoFileUpload(input){
 if(!input?.projectId||!input.name||!input.path)throw Error('video-upload-file requires projectId, name and path');
 const bytes=await readFile(input.path);
 if(bytes.length>30*1024*1024)throw Error('本机视频素材单个上限30MB');
 const mp4=bytes.length>=12&&bytes.toString('ascii',4,8)==='ftyp',webm=bytes.length>=4&&bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
 if(!mp4&&!webm)throw Error('请选择真实MP4或WebM视频文件');
 const form=new FormData();form.set('file',new Blob([bytes],{type:mp4?'video/mp4':'video/webm'}),`reference.${mp4?'mp4':'webm'}`);form.set('projectId',input.projectId);form.set('name',input.name);return form;
}
