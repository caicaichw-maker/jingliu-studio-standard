import React from 'react'
import { ActionIcon, Button, Group, Modal, Text, Textarea } from '@mantine/core'
import { IconBraces } from '@tabler/icons-react'
import type { PromptMediaKind } from '../../../../api/promptLibrary'
import { CharacterPromptComposer } from '../../../../domain/character-prompts/CharacterPromptComposer'

type CanvasPromptLibraryPickerProps = Readonly<{
  mediaType: PromptMediaKind
  currentPrompt?: string
  onPromptChange?: (promptText: string) => void
  disabled?: boolean
  onSelect: (promptText: string) => void
}>

export function CanvasPromptLibraryPicker({ mediaType, currentPrompt = '', onPromptChange, disabled = false, onSelect }: CanvasPromptLibraryPickerProps): JSX.Element {
  const isImage = mediaType === 'image'
  const mediaLabel = isImage ? '图片' : '视频'
  const label = isImage ? '从图片提示词库填入' : '编辑视频提示词'
  const [opened, setOpened] = React.useState(false)
  const [activeTab, setActiveTab] = React.useState<'character' | 'custom'>('character')
  const [draftPrompt, setDraftPrompt] = React.useState('')

  const handleApply = (prompt: string): void => {
    onSelect(prompt)
    setOpened(false)
  }

  return (
    <>
      <ActionIcon
        className="task-node-prompt__toolbar-button canvas-prompt-library-picker__trigger"
        variant="subtle" size="xs" disabled={disabled} aria-label={label} title={label}
        onMouseDown={event => event.stopPropagation()}
        onClick={event => {
          event.stopPropagation()
          setDraftPrompt(currentPrompt)
          setActiveTab(isImage ? 'character' : 'custom')
          setOpened(true)
        }}
      >
        <IconBraces className="task-node-prompt__toolbar-icon canvas-prompt-library-picker__trigger-icon" size={12} />
      </ActionIcon>

      <Modal
        className="canvas-prompt-library-modal"
        classNames={{
          overlay: 'canvas-prompt-library-modal__overlay',
          content: 'canvas-prompt-library-modal__content',
          header: 'canvas-prompt-library-modal__header',
          title: 'canvas-prompt-library-modal__title',
          close: 'canvas-prompt-library-modal__close',
          body: 'canvas-prompt-library-modal__body',
        }}
        opened={opened}
        onClose={() => setOpened(false)}
        title={isImage ? '图片提示词库' : '编辑视频提示词'}
        centered
        size="min(1060px, calc(100vw - 32px))"
        zIndex={4300}
        closeButtonProps={{ 'aria-label': '关闭提示词库' }}
        overlayProps={{ backgroundOpacity: 0.72, blur: 7 }}
      >
        {isImage && (
          <div className="canvas-prompt-library-modal__tabs" role="tablist" aria-label="图片提示词">
            <button className={`canvas-prompt-library-modal__tab${activeTab === 'character' ? ' is-active' : ''}`}
              type="button" role="tab" aria-selected={activeTab === 'character'} onClick={() => setActiveTab('character')}>人物特征</button>
            <button className={`canvas-prompt-library-modal__tab${activeTab === 'custom' ? ' is-active' : ''}`}
              type="button" role="tab" aria-selected={activeTab === 'custom'} onClick={() => setActiveTab('custom')}>自定义提示词</button>
          </div>
        )}
        {isImage && activeTab === 'character' ? (
          <CharacterPromptComposer currentPrompt={currentPrompt} applyLabel="应用到当前节点" onApply={handleApply} />
        ) : (
          <section className="canvas-prompt-library-modal__custom nodrag nopan nowheel">
            <Group className="canvas-prompt-library-modal__custom-heading" justify="space-between" gap="xs">
              <Text className="canvas-prompt-library-modal__custom-title" fw={650}>自定义提示词</Text>
              <Text className="canvas-prompt-library-modal__custom-count" size="xs" c="dimmed">{draftPrompt.length} 字</Text>
            </Group>
            <Textarea
              className="canvas-prompt-library-modal__custom-textarea"
              value={draftPrompt}
              onChange={event => {
                const nextPrompt = event.currentTarget.value
                setDraftPrompt(nextPrompt)
                onPromptChange?.(nextPrompt)
              }}
              aria-label="自定义提示词"
              placeholder={`输入当前${mediaLabel}节点的自定义提示词`}
              autosize minRows={12} maxRows={20} autoFocus
            />
            <Group className="canvas-prompt-library-modal__custom-actions" justify="flex-end" gap="xs">
              <Button className="canvas-prompt-library-modal__custom-apply" disabled={!draftPrompt.trim()}
                onClick={() => handleApply(draftPrompt.trim())}>保存并填入节点</Button>
            </Group>
          </section>
        )}
      </Modal>
    </>
  )
}
