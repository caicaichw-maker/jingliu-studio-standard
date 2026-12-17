import React, { useRef, useState } from 'react'
import { MultiSelect, Popover, Select } from '@mantine/core'
import { IconCheck, IconPlus } from '@tabler/icons-react'
import { useRFStore } from '../../canvas/store'
import { pickPrimaryImageFromNode } from '../../canvas/nodes/taskNode/upstreamReferences'

type Option = { value: string; label: string }
type Props = {
  sourceId: string | null; sourceOptions: Option[]; onSourceChange: (id: string | null) => void
  materialIds: string[]; materialOptions: Option[]; onMaterialsChange: (ids: string[]) => void
  importing: boolean; refresh: () => void; onImport: (files: File[]) => Promise<void>; onError: (message: string) => void
}

/** Uploads only add real canvas materials. Choosing files never starts analysis or generation. */
export function ReplicaUploadFields(props: Props): JSX.Element {
  const videoInput = useRef<HTMLInputElement>(null), imageInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState<'video' | 'image' | null>(null)
  const sourceName = props.sourceOptions.find(option => option.value === props.sourceId)?.label
  const previews = props.materialIds.flatMap(id => {
    const node = useRFStore.getState().nodes.find(node => node.id === id)
    const url = pickPrimaryImageFromNode(node)
    return url ? [{ id, url }] : []
  })
  const importFiles = (files: File[], kind: 'video' | 'image') => {
    setDragging(null)
    if (props.importing || !files.length) return
    if (kind === 'video' && (files.length !== 1 || !files[0].type.startsWith('video/'))) { props.onError('原视频框请选择一个视频文件；产品图片请放到右侧'); return }
    if (kind === 'image' && files.some(file => !file.type.startsWith('image/'))) { props.onError('产品图框只接收图片；原视频请放到左侧'); return }
    void props.onImport(files)
  }
  return <div className="ming-replica-inputs">
    <section className="ming-replica-input-card" data-dragging={dragging === 'video'} data-ready={Boolean(props.sourceId)} onDragOver={event => { event.preventDefault(); setDragging('video') }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(null) }} onDrop={event => { event.preventDefault(); importFiles(Array.from(event.dataTransfer.files), 'video') }}>
      <button type="button" className="ming-replica-upload-target" aria-label="上传原视频" disabled={props.importing} onClick={() => videoInput.current?.click()}>
        <span className="ming-replica-upload-mark">{props.sourceId ? <IconCheck size={22}/> : <IconPlus size={24}/>}</span>
        <strong>{props.sourceId ? '原视频已选好' : '上传原视频'}<small>必选</small></strong>
        <span className="ming-replica-upload-name" title={sourceName}>{sourceName || '点击上传，或将视频拖到这里'}</span>
        <small>{props.importing ? '正在上传素材…' : 'MP4 / WebM / MOV · ≤30MB · ≤120秒'}</small>
      </button>
      <footer><Popover position="bottom" width={280} withinPortal><Popover.Target><button type="button" disabled={props.importing} onClick={props.refresh}>从已有素材选择</button></Popover.Target><Popover.Dropdown><Select label="原视频" placeholder="搜索已上传的视频" data={props.sourceOptions} value={props.sourceId} onChange={props.onSourceChange} searchable clearable comboboxProps={{withinPortal:false}} onDropdownOpen={props.refresh}/></Popover.Dropdown></Popover>{props.sourceId && <button type="button" disabled={props.importing} onClick={() => props.onSourceChange(null)}>移除选择</button>}</footer>
    </section>
    <section className="ming-replica-input-card" data-dragging={dragging === 'image'} data-ready={props.materialIds.length > 0} onDragOver={event => { event.preventDefault(); setDragging('image') }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(null) }} onDrop={event => { event.preventDefault(); importFiles(Array.from(event.dataTransfer.files), 'image') }}>
      <button type="button" className="ming-replica-upload-target" aria-label="上传产品图或资料图" disabled={props.importing} onClick={() => imageInput.current?.click()}>
        {previews.length ? <span className="ming-replica-upload-thumbs">{previews.slice(0, 3).map(item => <img key={item.id} src={item.url} alt="已选资料图"/>)}</span> : <span className="ming-replica-upload-mark"><IconPlus size={24}/></span>}
        <strong>产品图 / 资料图<small>可选</small></strong>
        <span className="ming-replica-upload-name">{props.materialIds.length ? `已选 ${props.materialIds.length} 张，点击继续添加` : '点击上传或拖入，可选择多张'}</span>
        <small>不上传则保留原片内容</small>
      </button>
      <footer><Popover position="bottom" width={280} withinPortal><Popover.Target><button type="button" disabled={props.importing} onClick={props.refresh}>从已有素材选择</button></Popover.Target><Popover.Dropdown><MultiSelect label="产品图 / 资料图" placeholder="搜索已上传的图片" data={props.materialOptions} value={props.materialIds} onChange={props.onMaterialsChange} searchable clearable comboboxProps={{withinPortal:false}} onDropdownOpen={props.refresh}/></Popover.Dropdown></Popover>{props.materialIds.length > 0 && <button type="button" disabled={props.importing} onClick={() => props.onMaterialsChange([])}>清空选择</button>}</footer>
    </section>
    <input type="file" aria-label="选择原视频文件" accept="video/mp4,video/webm,video/quicktime" ref={videoInput} hidden onChange={event => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''; importFiles(files, 'video') }}/>
    <input type="file" aria-label="选择产品图片文件" accept="image/*" multiple ref={imageInput} hidden onChange={event => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''; importFiles(files, 'image') }}/>
  </div>
}
