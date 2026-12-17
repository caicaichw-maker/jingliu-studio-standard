import React from 'react'
import { Button, Group, Modal, Stack, Text, Textarea } from '@mantine/core'
import { listAdminLlmNodePresets, upsertAdminLlmNodePreset, type AdminLlmNodePresetDto, type LlmNodePresetDto } from '../../api/server'

export function BuiltInStyleEditor({ preset, onClose, onSaved }: {
  preset: Pick<LlmNodePresetDto, 'id' | 'title'>
  onClose: () => void
  onSaved: (preset: AdminLlmNodePresetDto) => void
}) {
  const [original, setOriginal] = React.useState<AdminLlmNodePresetDto | null>(null)
  const [prompt, setPrompt] = React.useState('')
  const [loading, setLoading] = React.useState(true)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const submitting = React.useRef(false)

  React.useEffect(() => {
    let active = true
    void listAdminLlmNodePresets({ type: 'image' }).then(items => {
      const current = items.find(item => item.id === preset.id)
      if (!current) throw new Error('未找到这条内置风格，请重新打开风格库')
      if (active) { setOriginal(current); setPrompt(current.prompt) }
    }).catch((failure: unknown) => {
      if (active) setError(failure instanceof Error ? failure.message : String(failure))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [preset.id])

  const save = async () => {
    if (!original || !prompt.trim() || submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      const current = (await listAdminLlmNodePresets({ type: 'image' })).find(item => item.id === original.id)
      if (!current || current.updatedAt !== original.updatedAt) throw new Error('风格已在其他位置修改，请保留当前文字，取消后重新打开再编辑')
      const saved = await upsertAdminLlmNodePreset({
        id: current.id, type: current.type, title: current.title, prompt: prompt.trim(),
        description: current.description ?? null, referenceImageUrl: current.referenceImageUrl ?? null,
        ...(current.styleReference ? { styleReference: current.styleReference } : {}),
        enabled: current.enabled, sortOrder: current.sortOrder,
      })
      onSaved(saved)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return <Modal className="built-in-style-editor" opened centered title={`编辑内置风格 · ${preset.title}`} size="lg" zIndex={12000}
    onClose={onClose} withCloseButton={false} closeOnClickOutside={false} closeOnEscape={!busy}>
    <Stack className="built-in-style-editor__body" gap="sm">
      <Textarea className="built-in-style-editor__prompt" label="通用风格提示词" data-autofocus value={prompt}
        onChange={event => setPrompt(event.currentTarget.value)} disabled={loading || busy} autosize minRows={8} maxRows={18} maxLength={8000}
        description="用于人物、场景、道具和视频的共同画风。人物参考板排版、网格和声音底栏应写在人物资产提示词中。" />
      <Text className="built-in-style-editor__hint" size="sm" c="dimmed">保存后供下一次选择或导入使用，已有画布节点保留当时的提示词。</Text>
      {loading && <Text className="built-in-style-editor__loading" size="sm" role="status">正在读取内置风格…</Text>}
      {error && <Text className="built-in-style-editor__error" size="sm" c="red.4" role="alert">{error}</Text>}
      <Group className="built-in-style-editor__actions" justify="flex-end" gap={8}>
        <Button className="built-in-style-editor__cancel" variant="default" disabled={busy} onClick={onClose}>取消</Button>
        <Button className="built-in-style-editor__save" loading={busy} disabled={loading || !original || !prompt.trim() || prompt.trim() === original.prompt}
          onClick={() => void save()}>保存内置风格</Button>
      </Group>
    </Stack>
  </Modal>
}
