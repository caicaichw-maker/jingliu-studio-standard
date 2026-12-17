import React from 'react'
import { Button, Group, Modal, Stack, Text } from '@mantine/core'
import { deleteLlmNodePreset, type LlmNodePresetDto } from '../../api/server'

export function DeleteStyleDialog({ preset, selected, onClose, onDeleted }: {
  preset: Pick<LlmNodePresetDto, 'id' | 'title' | 'scope'>
  selected: boolean
  onClose: () => void
  onDeleted: (id: string) => void
}) {
  const submitting = React.useRef(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')

  const confirm = async () => {
    if (submitting.current || preset.scope !== 'user') return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      await deleteLlmNodePreset(preset.id)
      onDeleted(preset.id)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '删除风格失败，请重试')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return <Modal opened centered onClose={onClose} title="删除自定义风格" zIndex={12000}
    data-ux-panel withCloseButton={false} closeOnClickOutside={false} closeOnEscape={!busy}>
    <Stack gap={12} data-ux-panel>
      <Text size="sm">从风格库删除「{preset.title}」？</Text>
      {selected && <Text size="sm" c="dimmed">此风格已设为当前项目默认，可在风格库顶部单独清除。</Text>}
      {error && <Text size="sm" c="red.4" role="alert">{error}</Text>}
      <Group justify="flex-end" gap={8}>
        <Button variant="default" size="sm" data-autofocus disabled={busy} onClick={onClose}>取消</Button>
        <Button color="red" size="sm" loading={busy} onClick={() => void confirm()}>删除风格</Button>
      </Group>
    </Stack>
  </Modal>
}
