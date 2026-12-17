import React from 'react'
import {
  IconPhoto,
  IconPhotoPlus,
  IconPlayerPlayFilled,
  IconSparkles,
} from '@tabler/icons-react'

export type MediaEmptyAction =
  | 'image-to-image'
  | 'image-upscale'
  | 'generate-image'
  | 'generate-video'

type MediaEmptyStateProps = {
  kind: 'image' | 'video'
  label?: string
  assetRole?: string
  overview?: boolean
  disabled?: boolean
  stopNodePropagation?: boolean
  onAction?: (action: MediaEmptyAction) => void
}

const IMAGE_ACTIONS = [
  { action: 'image-to-image' as const, label: '图生图', Icon: IconPhotoPlus },
  { action: 'image-upscale' as const, label: '图片高清', Icon: IconSparkles },
]

export function MediaEmptyState({
  kind,
  label = '',
  assetRole,
  overview = false,
  disabled = false,
  stopNodePropagation = true,
  onAction,
}: MediaEmptyStateProps): JSX.Element {
  const EmptyIcon = kind === 'image' ? IconPhoto : IconPlayerPlayFilled
  const name = label.trim()
  const roles: Record<string, string> = { character: '人物', pet: '宠物', scene: '场景', prop: '道具' }
  const category = kind === 'video' ? '视频分镜' : assetRole ? roles[assetRole] ?? '图片' : '图片'

  return (
    <div
      className={`tc-media-empty tc-media-empty--${kind}${overview ? ' tc-media-empty--overview' : ''}${name ? ' tc-media-empty--named' : ''}`}
      data-media-empty-kind={kind}
    >
      {name ? <div className="tc-media-empty__identity">
        <div className="tc-media-empty__name" title={name}>{name}</div>
        <div className="tc-media-empty__category"><EmptyIcon size={16} aria-hidden="true"/><span>{category}</span></div>
      </div> : <div className="tc-media-empty__hero" aria-hidden="true">
          <EmptyIcon className="tc-media-empty__hero-icon" stroke={kind === 'image' ? 1.45 : 0} />
        </div>}
      {!overview ? (
        <button
          className="tc-media-empty__generate"
          type="button"
          disabled={disabled || !onAction}
          onPointerDown={(event) => {
            event.stopPropagation()
          }}
          onClick={(event) => {
            event.stopPropagation()
            onAction?.(kind === 'video' ? 'generate-video' : 'generate-image')
          }}
        >
          生成
        </button>
      ) : null}
      {!overview && kind === 'image' ? (
        <div className="tc-media-empty__attempts">
          <span className="tc-media-empty__attempts-label">尝试：</span>
          <div className="tc-media-empty__attempt-list">
            {IMAGE_ACTIONS.map(({ action, label, Icon }) => (
              <button
                className="tc-media-empty__attempt"
                type="button"
                key={action}
                disabled={disabled || !onAction}
                onPointerDown={(event) => {
                  if (stopNodePropagation) event.stopPropagation()
                }}
                onClick={(event) => {
                  if (stopNodePropagation) event.stopPropagation()
                  onAction?.(action)
                }}
              >
                <Icon className="tc-media-empty__attempt-icon" size={16} stroke={1.8} />
                <span className="tc-media-empty__attempt-label">{label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
