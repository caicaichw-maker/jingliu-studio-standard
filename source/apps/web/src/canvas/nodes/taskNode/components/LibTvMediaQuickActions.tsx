import React from 'react'
import { usePromptPanel } from './ExpandablePromptPanel'
import './LibTvMediaQuickActions.css'
import {
  IconGitCompare,
  IconFocus2,
  IconFocusCentered,
  IconPhoto,
  IconSparkles,
  IconSwitchHorizontal,
  IconUser,
  IconBrain,
  IconLoader2,
} from '@tabler/icons-react'

type LibTvMediaQuickActionsProps = {
  kind: 'image' | 'video'
  disabled?: boolean
  referenceActive?: boolean
  markerActive?: boolean
  styleActive?: boolean
  replaceImageActive?: boolean
  replaceImageDisabled?: boolean
  optimizeBusy?: boolean
  optimizeDisabled?: boolean
  charactersActive?: boolean
  onReference: () => void
  onMarker: () => void
  onStyle?: () => void
  onReplaceImage?: () => void
  onOptimize?: () => void
  onCharacters?: () => void
  onCompare?: () => void
  onFocus: () => void
}

export function LibTvMediaQuickActions({
  kind,
  disabled = false,
  referenceActive = false,
  markerActive = false,
  styleActive = false,
  replaceImageActive = false,
  replaceImageDisabled = false,
  optimizeBusy = false,
  optimizeDisabled = false,
  charactersActive = false,
  onReference,
  onMarker,
  onStyle,
  onReplaceImage,
  onOptimize,
  onCharacters,
  onCompare,
  onFocus,
}: LibTvMediaQuickActionsProps): JSX.Element {
  const panel = usePromptPanel()
  const actions = kind === 'image'
    ? [
        { key: 'reference', label: '参考', Icon: IconPhoto, onClick: onReference, active: referenceActive },
        { key: 'marker', label: '标记', Icon: IconFocusCentered, onClick: onMarker, active: markerActive },
        { key: 'style', label: '风格', Icon: IconSparkles, onClick: onStyle, active: styleActive },
        { key: 'focus', label: '聚焦', Icon: IconFocus2, onClick: onFocus, active: false, allowWhenDisabled: true },
        ...(onReplaceImage ? [{ key: 'replace-image', label: '替换', Icon: IconSwitchHorizontal, onClick: onReplaceImage, active: replaceImageActive }] : []),
      ]
    : [
        { key: 'marker', label: '标记', Icon: IconFocusCentered, onClick: onMarker, active: markerActive },
        { key: 'reference', label: '参考', Icon: IconPhoto, onClick: onReference, active: referenceActive },
        { key: 'characters', label: '角色库', Icon: IconUser, onClick: onCharacters, active: charactersActive },
        { key: 'focus', label: '聚焦', Icon: IconFocus2, onClick: onFocus, active: false, allowWhenDisabled: true },
        ...(onOptimize ? [{ key: 'optimize', label: 'miim优化', Icon: IconBrain, onClick: onOptimize, active: false }] : []),
        ...(onCompare ? [{key:'compare',label:'对比',Icon:IconGitCompare,onClick:onCompare,active:false,allowWhenDisabled:true}] : []),
      ]

  return (
    <div className="tc-libtv-media-actions" aria-label={`${kind === 'image' ? '图片' : '视频'}快捷能力`}>
      {actions.map(({ key, label, Icon, onClick, active, allowWhenDisabled }) => (
        <button
          className={`tc-libtv-media-actions__item${active ? ' tc-libtv-media-actions__item--active' : ''}`}
          type="button"
          key={key}
          disabled={(disabled && !allowWhenDisabled) || !onClick || (key === 'optimize' && (optimizeBusy || optimizeDisabled)) || (key === 'replace-image' && replaceImageDisabled)}
          title={key === 'replace-image' ? '从画布选择图片，设为当前节点的主图' : key === 'optimize' ? optimizeDisabled ? '该节点提示词受任务保护，暂不能优化' : '使用设置里已保存的指令优化本节点提示词' : undefined}
          aria-label={key === 'optimize' ? 'miim优化' : undefined}
          aria-busy={key === 'optimize' ? optimizeBusy : undefined}
          aria-pressed={key === 'optimize'||key==='compare' ? undefined : active}
          onClick={() => {
            if (key === 'reference' || key === 'replace-image' || key === 'focus' || (key === 'marker' && kind === 'image')) {
              panel?.restore()
            }
            onClick?.()
          }}
        >
          {key === 'optimize' && optimizeBusy ? <IconLoader2 className="tc-libtv-media-actions__icon tc-libtv-media-actions__working" size={16}/> : <Icon className="tc-libtv-media-actions__icon" size={16} stroke={1.8} />}
          <span className="tc-libtv-media-actions__label">{key === 'optimize' && optimizeBusy ? '优化中…' : label}</span>
        </button>
      ))}
    </div>
  )
}
