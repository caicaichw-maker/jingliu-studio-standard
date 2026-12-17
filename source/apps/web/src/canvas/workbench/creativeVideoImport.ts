import {z} from 'zod'
import {API_BASE} from '../../api/server'
const receipt=z.object({id:z.string().min(1),data:z.object({url:z.string().url()})})
/** The local upload returns an asset DTO: its hosted URL lives in data.url. */
export async function importCreativeVideo(file:File,projectId:string):Promise<{url:string;assetId:string}>{
 if(!['video/mp4','video/webm','video/quicktime'].includes(file.type))throw new Error('请选择MP4、WebM或MOV视频')
 if(!file.size||file.size>30*1024*1024)throw new Error('原视频需为1字节至30MB，请先压缩后再导入')
 const form=new FormData();form.set('file',file);form.set('projectId',projectId);form.set('name',file.name)
 const response=await fetch(`${API_BASE}/assets/upload`,{method:'POST',credentials:'include',body:form}),body:unknown=await response.json()
 if(!response.ok)throw new Error(body&&typeof body==='object'&&'message'in body?String(body.message):'原片上传失败')
 const parsed=receipt.safeParse(body);if(!parsed.success)throw new Error('素材回执不完整，未建立原片节点')
 if(!/^https?:\/\//.test(parsed.data.data.url))throw new Error('原片未取得可访问的素材地址')
 return {assetId:parsed.data.id,url:parsed.data.data.url}
}
