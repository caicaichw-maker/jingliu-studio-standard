import React from 'react'
import { Button, Group, Modal, Stack, Text } from '@mantine/core'
import { IconSparkles } from '@tabler/icons-react'
import type { ChatQuickActionPreset } from './quickActions'
import './ChatStarterActions.css'

type StarterPreview = { scopeKey: string } & (
  | { kind: 'preset'; action: ChatQuickActionPreset }
  | { kind: 'storyboard' }
)

type ChatStarterActionsProps = {
  actions: readonly ChatQuickActionPreset[]
  disabled: boolean
  scopeKey: string
  projectLabel: string
  modelLabel: string
  modelReady: boolean
  onRunPreset: (action: ChatQuickActionPreset) => Promise<void>
  onStartStoryboard: () => Promise<void>
}

export function ChatStarterActions(props: ChatStarterActionsProps): JSX.Element {
  const { actions, disabled, scopeKey, projectLabel, modelLabel, modelReady, onRunPreset, onStartStoryboard } = props
  const [preview, setPreview] = React.useState<StarterPreview | null>(null)
  const pendingRef = React.useRef<StarterPreview | null>(null)

  const closePreview = React.useCallback(() => {
    pendingRef.current = null
    setPreview(null)
  }, [])

  React.useEffect(() => {
    closePreview()
  }, [scopeKey, modelLabel, closePreview])

  const openPreview = (next: StarterPreview) => {
    if (disabled || (next.kind === 'preset' && next.action.disabled)) return
    pendingRef.current = next
    setPreview(next)
  }

  const confirmStart = () => {
    const pending = pendingRef.current
    if (!pending || pending.scopeKey !== scopeKey || disabled || !modelReady) return
    if (pending.kind === 'preset' && pending.action.disabled) return
    // Consume before dispatch so repeated clicks cannot submit the same preview twice.
    closePreview()
    if (pending.kind === 'preset') void onRunPreset(pending.action)
    else void onStartStoryboard()
  }

  return <>
    {actions.length > 0 ? <div className="tc-ai-chat__starter-chips">
      {actions.map(action => <button key={action.key} type="button" className="tc-ai-chat__starter-chip"
        disabled={disabled || action.disabled === true}
        onClick={() => openPreview({ kind: 'preset', action, scopeKey })}>
        {action.label}
      </button>)}
    </div> : null}
    <button type="button" className="tc-sba-banner" disabled={disabled}
      onClick={() => openPreview({ kind: 'storyboard', scopeKey })}>
      <div className="tc-sba-banner__content">
        <IconSparkles className="tc-sba-banner__icon" size={18} aria-hidden="true" />
        <div className="tc-sba-banner__text">
          <span className="tc-sba-banner__title">沉浸式故事板创作</span>
          <span className="tc-sba-banner__desc">按故事分支逐步创作画面，开始前先查看说明</span>
        </div>
        <span className="tc-sba-banner__cta">查看说明</span>
      </div>
    </button>
    <Text className="chat-starter-preview-hint" size="xs" c="dimmed">快捷入口先预览，确认后才会调用模型。</Text>
    <Modal className="chat-starter-confirm" opened={preview !== null} onClose={closePreview}
      title="确认启动创作" centered size={460} zIndex={10010}>
      {preview ? <Stack gap="md">
        <div className="chat-starter-confirm__summary">
          <Text className="chat-starter-confirm__name" fw={600}>{preview.kind === 'preset' ? preview.action.label : '沉浸式故事板创作'}</Text>
          <Text className="chat-starter-confirm__description" size="sm">
            {preview.kind === 'preset' ? preview.action.description : '启动互动故事板对话，由 AI 随剧情分支推进画面创作。'}
          </Text>
        </div>
        <dl className="chat-starter-confirm__facts">
          <div><dt>当前项目</dt><dd>{projectLabel}</dd></div>
          <div><dt>对话模型</dt><dd>{modelLabel}</dd></div>
        </dl>
        <Text className="chat-starter-confirm__notice" size="sm">
          确认后会向此对话模型发送请求。创作任务可能继续调用图片或视频模型、修改画布，并产生对应供应商用量；实际进度可在 AI 执行台查看。
        </Text>
        {preview.kind === 'preset' ? <details className="chat-starter-confirm__request">
          <summary>查看将发送的完整指令</summary>
          <pre>{preview.action.prompt}</pre>
        </details> : null}
        {!modelReady ? <Text className="chat-starter-confirm__unavailable" size="sm" role="status">请先在对话底部选择可用模型，再启动任务。</Text> : null}
        {disabled ? <Text className="chat-starter-confirm__busy" size="sm" role="status">已有任务正在执行，请先等待完成或中断任务。</Text> : null}
        <Group className="chat-starter-confirm__actions" justify="flex-end">
          <Button className="chat-starter-confirm__cancel" variant="default" onClick={closePreview}>取消</Button>
          <Button className="chat-starter-confirm__start" disabled={disabled || !modelReady} onClick={confirmStart}>确认并开始</Button>
        </Group>
      </Stack> : null}
    </Modal>
  </>
}
