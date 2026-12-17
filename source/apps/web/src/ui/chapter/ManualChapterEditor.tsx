import React from 'react'
import { Button, Group, Stack, Text, TextInput } from '@mantine/core'

export type ManualChapterDraftInput = {
  title: string
}

type ManualChapterEditorProps = {
  mode: 'create' | 'edit'
  identity: string
  initialTitle?: string
  saving: boolean
  onCancel: () => void
  onSubmit: (input: ManualChapterDraftInput) => void
}

export function ManualChapterEditor({
  mode,
  identity,
  initialTitle = '',
  saving,
  onCancel,
  onSubmit,
}: ManualChapterEditorProps): JSX.Element {
  const [title, setTitle] = React.useState(initialTitle)

  React.useEffect(() => {
    setTitle(initialTitle)
  }, [identity, initialTitle])

  const normalizedTitle = title.trim()
  const submitLabel = mode === 'create' ? '创建并进入' : '保存标题'

  return (
    <form
      className="manual-chapter-editor"
      onSubmit={(event) => {
        event.preventDefault()
        if (!normalizedTitle || saving) return
        onSubmit({ title: normalizedTitle })
      }}
    >
      <Stack className="manual-chapter-editor__content" gap={8}>
        <Group className="manual-chapter-editor__heading" justify="space-between" wrap="nowrap">
          <Text className="manual-chapter-editor__title" size="xs" fw={600}>
            {mode === 'create' ? '新建一集' : '修改本集名称'}
          </Text>
        </Group>
        <TextInput
          className="manual-chapter-editor__title-input"
          label="本集名称"
          placeholder="例如：第一次登录《方舟》"
          value={title}
          maxLength={200}
          disabled={saving}
          autoFocus
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
        <Group className="manual-chapter-editor__actions" justify="flex-end" gap={6} wrap="nowrap">
          <Button
            className="manual-chapter-editor__cancel"
            size="compact-xs"
            variant="subtle"
            disabled={saving}
            onClick={onCancel}
          >
            取消
          </Button>
          <Button
            className="manual-chapter-editor__submit"
            size="compact-xs"
            type="submit"
            loading={saving}
            disabled={!normalizedTitle}
          >
            {submitLabel}
          </Button>
        </Group>
      </Stack>
    </form>
  )
}
