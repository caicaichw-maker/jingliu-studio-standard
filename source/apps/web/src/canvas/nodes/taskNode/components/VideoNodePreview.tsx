import { ManagedImage } from '../../../../domain/resource-runtime/components/ManagedImage'
import { SkeletonVideoFrame } from './SkeletonVideoFrame'
import { MediaEmptyState, type MediaEmptyAction } from './MediaEmptyState'
import { VideoIdleFrame } from './VideoIdleFrame'

type VideoNodePreviewProps = {
  src: string
  poster?: string | null
  nodeId?: string
  focused?: boolean
  posterRequestedWidth?: number
  label: string
  overview: boolean
  disabled?: boolean
  onEmptyAction?: (action: MediaEmptyAction) => void
}

/** Overview uses a poster or cached still pixels, without mounting the playback surface. */
export function VideoNodePreview({
  src,
  poster,
  nodeId,
  focused = false,
  posterRequestedWidth,
  label,
  overview,
  disabled = false,
  onEmptyAction,
}: VideoNodePreviewProps): JSX.Element {
  const interactive = !overview && src.length > 0
  return (
    <div
      className="tc-task-node__video-preview"
      data-video-preview-mode={interactive ? 'interactive' : poster ? 'poster' : src ? 'frame' : 'placeholder'}
      style={{ position: 'absolute', inset: 0, background: '#24272e' }}
    >
      {interactive ? (
        <SkeletonVideoFrame
          key={src}
          src={src}
          poster={poster}
          nodeId={nodeId}
          focused={focused}
          posterRequestedWidth={posterRequestedWidth}
          showIdleFrame={!poster}
        />
      ) : poster ? (
        <ManagedImage
          className="tc-task-node__skeleton-thumb"
          src={poster}
          alt={label || '预览'}
          priority={overview ? 'prefetch' : 'visible'}
          ownerNodeId={nodeId}
          ownerSurface="task-node-skeleton"
          ownerRequestKey={nodeId ? `task-node-skeleton:${nodeId}` : undefined}
          requestedSize={posterRequestedWidth ? { width: posterRequestedWidth } : undefined}
          draggable={false}
          decoding="async"
          referrerPolicy="no-referrer"
          style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain' }}
        />
      ) : src ? (
        <VideoIdleFrame
          key={src}
          className="tc-task-node__skeleton-thumb tc-task-node__video-idle"
          src={src}
          label={`${label || '视频'}（静止预览）`}
          style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain', pointerEvents: 'none' }}
        />
      ) : (
        <MediaEmptyState kind="video" label={label} overview={overview} disabled={disabled} onAction={onEmptyAction} />
      )}
      {!src && poster && (
        <span className="video-node-preview__span" style={{ position: 'absolute', left: 8, bottom: 8, padding: '4px 8px', borderRadius: 6,
          background: 'rgba(0,0,0,0.72)', color: '#fff', fontSize: 12, pointerEvents: 'none' }}>
          参考图预览 · 尚无视频结果
        </span>
      )}
    </div>
  )
}
