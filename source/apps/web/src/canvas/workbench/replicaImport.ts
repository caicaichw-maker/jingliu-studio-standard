import {uploadServerAssetFile} from '../../api/server'
import {useRFStore} from '../store'
import {importCreativeVideo} from './creativeVideoImport'
import {requireWorkbenchScope,assertWorkbenchScope} from './workbenchScope'

export type ImportedReplicaFile = {id: string; label: string; url: string; kind: 'video' | 'image'}

/** A package is one source video and its images. Every receipt lands in the current graph. */
export async function importReplicaPackage(files: File[], onImported: (file: ImportedReplicaFile) => void): Promise<void> {
  const videos=files.filter(file=>file.type.startsWith('video/'))
  if(videos.length>1)throw new Error('每批请选择一个原视频及其资料图；下一部视频请添加为新批次')
  if(files.some(file=>!file.type.startsWith('video/')&&!file.type.startsWith('image/')))throw new Error('请选择视频文件和图片资料')
  const scope=requireWorkbenchScope()
  for(const file of files) {
    assertWorkbenchScope(scope)
    const kind=file.type.startsWith('video/')?'video':'image'
    const receipt=kind==='video'
      ? await importCreativeVideo(file,scope.projectId)
      : await uploadServerAssetFile(file,file.name,{taskKind:'image_edit',projectId:scope.projectId}).then(asset=>({url:asset.data?.url,assetId:asset.id}))
    assertWorkbenchScope(scope)
    const url=typeof receipt.url==='string'?receipt.url.trim():''
    if(!url)throw new Error(`「${file.name}」上传没有返回素材地址，请重新导入该文件`)
    const id=`replica-${kind==='video'?'source':'material'}-${crypto.randomUUID()}`
    useRFStore.getState().addNode('taskNode',file.name,{nodeId:id,kind,assetId:receipt.assetId,status:'success',
      ...(kind==='video'?{workbenchSource:true,canvasMediaRole:'reference',videoUrl:url,videoResults:[{url,assetId:receipt.assetId}],videoPrimaryIndex:0}
        :{imageUrl:url,imageResults:[{url,assetId:receipt.assetId}],imagePrimaryIndex:0})})
    onImported({id,label:file.name,url,kind})
  }
}
