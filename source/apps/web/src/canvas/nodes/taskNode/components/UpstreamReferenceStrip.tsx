import React from 'react'
import { usePromptPanel } from './ExpandablePromptPanel'
import { createPortal } from 'react-dom'
import { Text, Tooltip } from '@mantine/core'
import { IconGripVertical, IconPhoto, IconPlayerPlay, IconPlus, IconX } from '@tabler/icons-react'
import type { OrderedUpstreamReferenceItem } from '../upstreamReferences'
import { ManagedImage } from '../../../../domain/resource-runtime'
import { useUIStore } from '../../../../ui/uiStore'

type UpstreamReferenceStripProps = {
  submissionRecord?: React.ReactNode
  targetNodeId: string
  items: OrderedUpstreamReferenceItem[]
  onRemove: (edgeId: string) => void
  onRestoreCurrentImage?: () => void
  onReorder: (draggedEdgeId: string, targetEdgeId: string) => void
  onToggleCanvasReferencePicker: () => void
  canvasReferencePickerActive: boolean
}

type VideoPopupPos = { left: number; top: number }

function VideoFirstFrameThumb({ src }: { src: string }) {
  const ref = React.useRef<HTMLVideoElement>(null)
  return (
    <video
      ref={ref}
      className="tc-task-node__upstream-reference-image tc-task-node__upstream-reference-video-thumb"
      src={src}
      crossOrigin="anonymous"
      preload="metadata"
      muted
      playsInline
      onLoadedMetadata={() => {
        if (ref.current) ref.current.currentTime = 0
      }}
    />
  )
}

function VideoReferenceCard({
  item,
  index,
  targetNodeId,
  onRemove,
  onReorder,
  draggedEdgeId,
  setDraggedEdgeId,
}: {
  item: OrderedUpstreamReferenceItem
  index: number
  targetNodeId: string
  onRemove: (edgeId: string) => void
  onReorder: (draggedEdgeId: string, targetEdgeId: string) => void
  draggedEdgeId: string | null
  setDraggedEdgeId: (id: string | null) => void
}) {
  const [popupPos, setPopupPos] = React.useState<VideoPopupPos | null>(null)
  const cardRef = React.useRef<HTMLDivElement>(null)

  const handleMouseEnter = React.useCallback(() => {
    if (!item.videoUrl) return
    const rect = cardRef.current?.getBoundingClientRect()
    if (!rect) return
    const POPUP_W = 256
    const POPUP_H = 144
    const GAP = 8
    setPopupPos({
      left: Math.max(4, rect.left + rect.width / 2 - POPUP_W / 2),
      top: rect.top - GAP - POPUP_H,
    })
  }, [item.videoUrl])

  const handleMouseLeave = React.useCallback(() => {
    setPopupPos(null)
  }, [])

  return (
    <>
      <div
        ref={cardRef}
        data-reference-edge={item.edgeId} tabIndex={0}
        className={[
          'tc-task-node__upstream-reference-card',
          'tc-task-node__upstream-reference-card--video-source',
          draggedEdgeId === item.edgeId ? 'tc-task-node__upstream-reference-card--dragging' : '',
        ].join(' ')}
        title={item.label}
        draggable
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onDragStart={(event) => {
          setDraggedEdgeId(item.edgeId)
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', item.edgeId)
        }}
        onDragEnd={() => setDraggedEdgeId(null)}
        onDragOver={(event) => {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
        }}
        onDrop={(event) => {
          event.preventDefault()
          const sourceEdgeId = event.dataTransfer.getData('text/plain') || draggedEdgeId
          setDraggedEdgeId(null)
          if (!sourceEdgeId || sourceEdgeId === item.edgeId) return
          onReorder(sourceEdgeId, item.edgeId)
        }}
      >
        {item.previewUrl ? (
          <ManagedImage
            className="tc-task-node__upstream-reference-image"
            src={item.previewUrl}
            alt={item.label}
            kind="preview"
            variantKey="preview"
            priority="prefetch"
            ownerNodeId={targetNodeId}
            ownerSurface="task-node-upstream-reference"
            ownerRequestKey={`task-node-upstream-reference:${targetNodeId}:${item.edgeId}`}
            loading="lazy"
            decoding="async"
            fetchPriority="low"
            referrerPolicy="no-referrer"
          />
        ) : item.videoUrl ? (
          <VideoFirstFrameThumb src={item.videoUrl} />
        ) : null}

        <span className="tc-task-node__upstream-reference-video-badge" aria-hidden="true">
          <IconPlayerPlay size={7} stroke={2.5} />
        </span>
        <span className="tc-task-node__upstream-reference-drag-handle" aria-hidden="true">
          <IconGripVertical size={10} stroke={1.8} />
        </span>
        <span className="tc-task-node__upstream-reference-order">{index + 1}</span>
        <button
          className="tc-task-node__upstream-reference-remove"
          type="button"
          aria-label={`断开 ${item.label} 连线`}
          draggable={false}
          onDragStart={(e) => e.stopPropagation()}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            onRemove(item.edgeId)
          }}
        >
          <IconX size={10} stroke={2.5} color="rgba(246,247,249,0.95)" />
        </button>
      </div>

      {popupPos && item.videoUrl &&
        createPortal(
          <div
            className="tc-task-node__upstream-video-popup"
            style={{ left: popupPos.left, top: popupPos.top }}
          >
            <video
              className="tc-task-node__upstream-video-popup-player"
              src={item.videoUrl}
              crossOrigin="anonymous"
              autoPlay
              loop
              muted
              playsInline
            />
          </div>,
          document.body,
        )}
    </>
  )
}

function UpstreamReferenceStrip({
  submissionRecord,
  targetNodeId,
  items,
  onRemove,
  onReorder,
  onToggleCanvasReferencePicker,
  canvasReferencePickerActive,
  onRestoreCurrentImage,
}: UpstreamReferenceStripProps) {
  const panel = usePromptPanel()
  const [pointed, setPointed] = React.useState<string | null>(null)
  const [focused, setFocused] = React.useState<string | null>(null)
  const strip = React.useRef<HTMLDivElement>(null)
  const traced = items.find(item => item.edgeId === (pointed ?? focused))
  React.useEffect(() => {
    if (!traced || traced.isCurrentImage) return
    const nodeSelector = (id: string) => `.react-flow__node[data-id="${CSS.escape(id)}"]`
    const graph = strip.current?.closest('.react-flow') ??
      document.querySelector(nodeSelector(targetNodeId))?.closest('.react-flow')
    if (!graph) return
    const edge = graph.querySelector(`.react-flow__edge[data-id="${CSS.escape(traced.edgeId)}"]`)
    const source = graph.querySelector(nodeSelector(traced.sourceNodeId))
    graph.classList.add('tc-reference-tracing')
    edge?.classList.add('tc-reference-traced')
    source?.classList.add('tc-reference-source')
    return () => {
      graph.classList.remove('tc-reference-tracing')
      edge?.classList.remove('tc-reference-traced')
      source?.classList.remove('tc-reference-source')
    }
  }, [targetNodeId, traced?.edgeId, traced?.sourceNodeId, traced?.isCurrentImage])
  const thumbnailAt = (target: EventTarget | null) => target instanceof Element
    ? target.closest<HTMLElement>('[data-reference-edge]')?.dataset.referenceEdge ?? null : null
  const [draggedEdgeId, setDraggedEdgeId] = React.useState<string | null>(null)
  const openPreview = useUIStore((s) => s.openPreview)

  return (
    <div ref={strip} className="tc-task-node__upstream-reference-strip" aria-label="参考图"
      onPointerOver={e=>setPointed(thumbnailAt(e.target))} onPointerLeave={()=>setPointed(null)}
      onFocus={e=>setFocused(thumbnailAt(e.target))} onBlur={e=>setFocused(thumbnailAt(e.relatedTarget))}>
      {canvasReferencePickerActive && <Text size="xs" c="dimmed">点击画布图片直接连接</Text>}
      {submissionRecord}
      <div className="tc-task-node__upstream-reference-strip-list">
        {items.map((item, index) =>
          item.sourceKind === 'video' ? (
            <VideoReferenceCard
              key={item.edgeId}
              item={item}
              index={index}
              targetNodeId={targetNodeId}
              onRemove={onRemove}
              onReorder={onReorder}
              draggedEdgeId={draggedEdgeId}
              setDraggedEdgeId={setDraggedEdgeId}
            />
          ) : (
            <Tooltip
              key={`${item.edgeId}-${item.previewUrl}`}
              label={
                <div style={{ width: 240, maxWidth: 'calc(100vw - 32px)' }}>
                  <ManagedImage
                    className="tc-task-node__reference-hover-image"
                    src={item.previewUrl}
                    alt={item.label}
                    kind="preview"
                    variantKey="preview"
                    priority="visible"
                    ownerNodeId={targetNodeId}
                    ownerSurface="task-node-upstream-reference"
                    ownerRequestKey={`task-node-reference-hover:${targetNodeId}:${item.edgeId}`}
                    referrerPolicy="no-referrer"
                    style={{ display: 'block', width: '100%', height: 180, objectFit: 'contain', borderRadius: 6, background: '#171719' }}
                  />
                  <Text size="xs" mt={6} lineClamp={2}>{item.label}</Text>
                </div>
              }
              position="top"
              withinPortal
              disabled={draggedEdgeId !== null}
              withArrow
              openDelay={220}
              styles={{ tooltip: { padding: 8, pointerEvents: 'none', background: '#252527', color: '#f4f4f5', border: '1px solid #45454a', borderRadius: 8 } }}
            >
              <div
                className={[
                  'tc-task-node__upstream-reference-card',
                  item.isCurrentImage ? 'tc-task-node__upstream-reference-card--current-image' : '',
                  draggedEdgeId === item.edgeId ? 'tc-task-node__upstream-reference-card--dragging' : '',
                ].join(' ')}
                data-reference-edge={item.edgeId} tabIndex={0}
                draggable={!item.isCurrentImage}
                onDragStart={(event) => {
                  if (item.isCurrentImage) { event.preventDefault(); return }
                  setDraggedEdgeId(item.edgeId)
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', item.edgeId)
                }}
                onDragEnd={() => setDraggedEdgeId(null)}
                onDragOver={(event) => {
                  if (item.isCurrentImage) return
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'move'
                }}
                onDrop={(event) => {
                  if (item.isCurrentImage) return
                  event.preventDefault()
                  const sourceEdgeId = event.dataTransfer.getData('text/plain') || draggedEdgeId
                  setDraggedEdgeId(null)
                  if (!sourceEdgeId || sourceEdgeId === item.edgeId) return
                  onReorder(sourceEdgeId, item.edgeId)
                }}
              >
                <ManagedImage
                  className="tc-task-node__upstream-reference-image"
                  src={item.previewUrl}
                  alt={item.label}
                  kind="preview"
                  variantKey="preview"
                  priority="prefetch"
                  ownerNodeId={targetNodeId}
                  ownerSurface="task-node-upstream-reference"
                  ownerRequestKey={`task-node-upstream-reference:${targetNodeId}:${item.edgeId}`}
                  loading="lazy"
                  decoding="async"
                  fetchPriority="low"
                  referrerPolicy="no-referrer"
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    if (item.previewUrl) openPreview({ url: item.previewUrl, kind: 'image', name: item.label })
                  }}
                  style={{ cursor: 'zoom-in' }}
                />
                {!item.isCurrentImage && <span className="tc-task-node__upstream-reference-drag-handle" aria-hidden="true">
                  <IconGripVertical size={10} stroke={1.8} />
                </span>}
                <span className="tc-task-node__upstream-reference-order">
                  {item.isCurrentImage ? '1·底图' : index + 1}
                </span>
                <button
                  className="tc-task-node__upstream-reference-remove"
                  type="button"
                  aria-label={item.isCurrentImage ? '取消使用当前主图' : `断开 ${item.label} 连线`}
                  draggable={false}
                  onDragStart={(e) => e.stopPropagation()}
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    onRemove(item.edgeId)
                  }}
                >
                  <IconX size={10} stroke={2.5} color="rgba(246,247,249,0.95)" />
                </button>
              </div>
            </Tooltip>
          ),
        )}
        {onRestoreCurrentImage && (
          <Tooltip label="使用当前主图作为底图" withArrow openDelay={180}>
            <button
              className="tc-task-node__upstream-reference-add tc-task-node__upstream-reference-restore"
              type="button"
              aria-label="使用当前主图作为底图"
              onClick={(event) => { event.preventDefault(); event.stopPropagation(); onRestoreCurrentImage() }}
            >
              <IconPhoto className="tc-task-node__upstream-reference-restore-icon" size={14} stroke={2} />
            </button>
          </Tooltip>
        )}
        <Tooltip
          label={canvasReferencePickerActive ? '退出从画布选择参考' : '从画布选择参考'}
          withArrow
          openDelay={180}
        >
          <button
            className={[
              'tc-task-node__upstream-reference-add',
              canvasReferencePickerActive ? 'tc-task-node__upstream-reference-add--active' : '',
            ].join(' ')}
            type="button"
            aria-label={canvasReferencePickerActive ? '退出从画布选择参考' : '从画布选择参考'}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              panel?.restore()
              onToggleCanvasReferencePicker()
            }}
          >
            <IconPlus size={14} stroke={2} />
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

const _UpstreamReferenceStrip = React.memo(UpstreamReferenceStrip)
export { _UpstreamReferenceStrip as UpstreamReferenceStrip }
