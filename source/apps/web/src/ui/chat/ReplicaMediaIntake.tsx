import React from 'react'
import { ActionIcon, Alert, Button, Select } from '@mantine/core'
import { IconUpload, IconX } from '@tabler/icons-react'
import { useRFStore } from '../../canvas/store'
import { importReplicaPackage } from '../../canvas/workbench/replicaImport'
import type { CreativeGuideScope } from '../creative-guide/creativeGuideClient'
import { ChatVideoAttachment } from './ChatVideoAttachment'
import { recordReplicaUpload, replicaScopeKey, useReplicaMediaSelection, type ReplicaImageUse } from './replicaMediaSelection'

const uses = [{value:'prop',label:'商品 / 道具参考'},{value:'character',label:'人物身份参考'},{value:'pet',label:'宠物参考'},{value:'scene',label:'场景参考'},{value:'context',label:'仅事实资料（不进生成）'}]
export function ReplicaMediaIntake({ scope, initialSourceId, disabled, onBusyChange, materialsOnly = false }: { scope: CreativeGuideScope; initialSourceId?: string; disabled: boolean; onBusyChange: (busy: boolean) => void; materialsOnly?: boolean }): JSX.Element {
  const nodes = useRFStore(state => state.nodes)
  const selection = useReplicaMediaSelection(state => state.selections[replicaScopeKey(scope)])
  const patch = useReplicaMediaSelection(state => state.patch)
  const [busy,setBusy] = React.useState(false), [error,setError] = React.useState('')
  const file = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => { if (initialSourceId) patch(scope,{sourceId:initialSourceId}) }, [initialSourceId,scope.projectId,scope.flowId])
  React.useEffect(() => { onBusyChange(busy); return () => onBusyChange(false) }, [busy,onBusyChange])
  const source = nodes.find(node => node.id === selection?.sourceId)
  const sourceOptions = nodes.filter(node => node.data.kind === 'video' && node.data.videoUrl)
    .map(node => ({ value: node.id, label: String(node.data.label || node.id) }))
  const materialOptions = nodes.filter(node => node.data.imageUrl && !selection?.materials[node.id])
    .map(node => ({ value: node.id, label: String(node.data.label || node.id) }))
  const locked = disabled || busy
  const chooseUse = (id: string, value: ReplicaImageUse) => {
    patch(scope,{materials:{...selection?.materials,[id]:value}})
    // The explicit user's category is persisted; information does not acquire a generation role.
    if (value !== 'context') useRFStore.getState().updateNodeData(id,{replicaAssetRole:value})
  }
  return <div className="ming-production-composer replica-media-intake" aria-label="复刻原片与资料">
    {!materialsOnly && <div className="replica-media-source">
      {source && typeof source.data.videoUrl === 'string' && <ChatVideoAttachment key={source.data.videoUrl} url={source.data.videoUrl} title={String(source.data.label || '原片')}/>}
      <Select className="replica-media-source-select" size="xs" label="原视频" placeholder="选画布视频" data={sourceOptions}
        value={selection?.sourceId ?? null} onChange={sourceId => patch(scope, { sourceId })} disabled={locked}
        searchable nothingFoundMessage="没有匹配的视频" comboboxProps={{ withinPortal: true, zIndex: 10060 }}/>
      <Button size="xs" variant="default" leftSection={<IconUpload size={15}/>} loading={busy}
        disabled={disabled} onClick={() => file.current?.click()}>上传文件</Button>
    </div>}
    <div className="replica-media-materials">
      <Select size="xs" aria-label="添加已有资料图" placeholder="添加画布资料图" data={materialOptions} value={null}
        onChange={id => { if (id) patch(scope, { materials: { ...selection?.materials, [id]: 'context' } }) }}
        disabled={locked} searchable nothingFoundMessage="没有可添加的图片" comboboxProps={{ withinPortal: true, zIndex: 10060 }}/>
    {Object.entries(selection?.materials??{}).map(([id,usage])=>{
      const image=nodes.find(node=>node.id===id)
      const name = String(image?.data.label || '资料图已不可用')
      return <div key={id} className="replica-media-material">
        {typeof image?.data.imageUrl === 'string' && <img src={image.data.imageUrl} alt="" width={36} height={36}/>}
        <div className="replica-media-material-details">
          <span title={name}>{name}</span>
          <Select size="xs" aria-label={`${name}的用途`} data={uses} value={usage} onChange={value => { if (value) chooseUse(id, value as ReplicaImageUse) }}
            disabled={locked} comboboxProps={{ withinPortal: true, zIndex: 10060 }}/>
        </div>
        <ActionIcon size="lg" variant="subtle" aria-label={`移除资料${name}`} disabled={locked} onClick={() => {
          const materials = { ...selection?.materials }
          delete materials[id]
          patch(scope, { materials })
        }}><IconX size={15}/></ActionIcon>
      </div>
    })}
    </div>
    {materialsOnly && <Button size="xs" variant="default" leftSection={<IconUpload size={15}/>} loading={busy}
      disabled={disabled} onClick={() => file.current?.click()}>上传资料图</Button>}
    <input ref={file} type="file" hidden multiple accept={materialsOnly ? 'image/*' : 'video/mp4,video/webm,video/quicktime,image/*'} aria-label={materialsOnly ? '上传复刻资料图' : '上传复刻原片与资料'} onChange={event=>{
      const files=Array.from(event.currentTarget.files??[]);event.currentTarget.value='';if(!files.length)return
      if (materialsOnly && files.some(item => !item.type.startsWith('image/'))) { setError('请选择图片文件'); return }
      setBusy(true);setError('')
      void importReplicaPackage(files, item => recordReplicaUpload(scope, item))
        .catch(cause=>setError(cause instanceof Error?cause.message:String(cause))).finally(()=>setBusy(false))
    }}/>
    {error&&<Alert color="red" role="alert">{error}</Alert>}
  </div>
}
