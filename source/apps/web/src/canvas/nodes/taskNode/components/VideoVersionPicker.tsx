import { useMemo, useState } from 'react'
import { IconHistory } from '@tabler/icons-react'
import { useRFStore } from '../../../store'
import { VideoResultModal } from '../VideoResultModal'
import './videoVersionPicker.css'
import { useUIStore } from '../../../../ui/uiStore'
import { openShotPlayback } from '../../../workbench/doubao/shotPlaybackWindow'
import { revealLocalMediaFile } from '../../../../ui/desktop-media/revealLocalMedia'
import { toast } from '../../../../ui/toast'

type Row = { sourceIndex: number; url: string; title?: string; thumbnailUrl?: string | null; duration?: number; assetId?: string }
const text = (value: unknown) => typeof value === 'string' ? value : undefined
export function videoVersions(data: Record<string, unknown>): Row[] {
  return Array.isArray(data.videoResults) ? data.videoResults.flatMap((value, sourceIndex) => {
    if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string' || !value.url) return []
    const row = value as Record<string, unknown>
    return [{ sourceIndex, url: value.url, title: text(row.title), thumbnailUrl: text(row.thumbnailUrl), duration: typeof row.duration === 'number' ? row.duration : undefined, assetId: text(row.assetId) }]
  }) : []
}
export function videoVersionSelection(rows: Row[], index: number): Record<string, unknown> | null {
  const row = rows[index]
  return row ? { videoPrimaryIndex: row.sourceIndex, videoUrl: row.url, assetId: row.assetId ?? null, videoThumbnailUrl: row.thumbnailUrl ?? null, videoTitle: row.title ?? null, videoDuration: row.duration ?? null } : null
}
export function VideoVersionPicker({ nodeId, inline = false }: { nodeId: string; inline?: boolean }) {
  const data = useRFStore(state => state.nodes.find(node => node.id === nodeId)?.data)
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null)
  const rows = useMemo(() => data ? videoVersions(data) : [], [data])
  if (rows.length < 2) return null
  const primary = rows.find(row => row.sourceIndex === data?.videoPrimaryIndex) ?? rows.find(row => row.url === data?.videoUrl)
  const index = primary ? rows.indexOf(primary) : 0
  return <span className="tc-video-versions" data-inline={inline} onPointerDown={event=>event.stopPropagation()} onClick={event=>event.stopPropagation()}>
    <button type="button" className="nodrag nopan" aria-label={`视频版本，共${rows.length}个`} title="查看历史视频并选择主版本" onClick={event=>setPortalTarget(event.currentTarget.ownerDocument.body)}><IconHistory size={15}/><span>版本 {index+1}/{rows.length}</span></button>
    {portalTarget&&<VideoResultModal opened portalTarget={portalTarget} onClose={()=>setPortalTarget(null)} videos={rows} primaryIndex={index} onSelectPrimary={(_index,url)=>{
      const graph=useRFStore.getState(),fresh=graph.nodes.find(node=>node.id===nodeId)?.data
      if(!fresh)return
      const current=videoVersions(fresh),patch=videoVersionSelection(current,current.findIndex(row=>row.url===url))
      if(patch){
        const isBusy = ['running', 'queued', 'pending'].includes(String(fresh.status || ''))
        graph.updateNodeData(nodeId,{
          ...patch,
          ...(!isBusy ? { status: 'success' } : {}),
          ...(typeof fresh.doubaoTransferId==='string'?{doubaoResultAppliedTransferId:fresh.doubaoTransferId}:{}),
        })
        useUIStore.setState({ isDirty: true })
      }
    }} onPreview={video=>{
      const label = video.title || (typeof data?.label === 'string' && data.label.trim() ? data.label : '视频版本')
      if (window.mingDesktop?.presentShotPlayback) {
        openShotPlayback(video.url, label, video.thumbnailUrl || undefined)
        return
      }
      useUIStore.getState().openPreview({url:video.url,kind:'video',name:label})
    }} onRevealFile={video=>{
      void revealLocalMediaFile(video.url)
        .then(res => toast(res.message, res.status === 'revealed' || res.status === 'opened-folder' ? 'success' : 'info'))
        .catch((cause: unknown) => toast(cause instanceof Error ? cause.message : '打开视频存放位置失败', 'error'))
    }} galleryCardBackground="var(--app-surface, #19191d)" mediaFallbackSurface="#111113" mediaFallbackText="#a9afb9"/>}
  </span>
}
