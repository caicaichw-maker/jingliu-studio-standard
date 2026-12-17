import React from 'react'
import { ActionIcon, Alert, Button, FileButton, Group, Select, Stack, Text, TextInput } from '@mantine/core'
import { IconArrowDown, IconArrowUp, IconUpload, IconX } from '@tabler/icons-react'
import { useModelOptionsState, findModelOptionByIdentifier } from '../../config/useModelOptions'
import { parseVideoModelCatalogConfig } from '../../config/modelCatalogMeta'
import { uploadServerAssetFile } from '../../api/server'
import { useRFStore } from '../store'
import { useUIStore } from '../../ui/uiStore'
import { requireWorkbenchScope, assertWorkbenchScope } from './workbenchScope'
import { h3AudioReferences } from './h3AudioReferences'
import type { H3AudioReference } from '../../../../../packages/schemas/h3-prompt'
import './h3Audio.css'

export function H3AudioReferenceFields({ nodeId, data, disabled }: { nodeId: string; data: Record<string, unknown>; disabled: boolean }): JSX.Element | null {
  const catalog = useModelOptionsState('video'), option = findModelOptionByIdentifier(catalog.options, String(data.videoModel || ''))
  const config = parseVideoModelCatalogConfig(option?.meta), maximum = config?.supportsReferenceAudios ? config.maxReferenceAudios ?? 0 : 0
  const [error, setError] = React.useState(''), [uploading, setUploading] = React.useState(false)
  const [choices, setChoices] = React.useState<{ value: string; label: string }[]>([])
  let references: H3AudioReference[] = []
  try { references = h3AudioReferences(data) } catch (cause: unknown) { return <Alert className="h3-audio-error" color="red">{cause instanceof Error ? cause.message : String(cause)}</Alert> }
  const patch = (next: H3AudioReference[]) => { useRFStore.getState().updateNodeData(nodeId, { h3ReferenceAudios: next }); useUIStore.getState().setDirty(true) }
  if (!maximum && !references.length) return null
  const edit = (index: number, changes: Partial<H3AudioReference>) => patch(references.map((ref, i) => i === index ? { ...ref, ...changes } : ref))
  const move = (index: number, delta: number) => { const next = [...references]; [next[index], next[index + delta]] = [next[index + delta], next[index]]; patch(next) }
  return <Stack className="h3-audio-fields nodrag nowheel" gap="xs">
    <Group className="h3-audio-heading" justify="space-between"><Text className="h3-audio-label" size="xs" fw={600}>参考音频 · {references.length}/{maximum}</Text><FileButton accept="audio/mpeg,audio/wav,audio/x-wav,.mp3,.wav" multiple onChange={files => {
      if (!files.length) return
      if (references.length + files.length > maximum) { setError(`此工作流最多接收 ${maximum} 段音频，请减少选择`); return }
      if (files.some(file => !/\.(mp3|wav)$/i.test(file.name) || file.size > 32 * 1024 * 1024)) { setError('请选择 32 MB 以内的 MP3/WAV 文件'); return }
      const scope = requireWorkbenchScope(); setUploading(true); setError('')
      void (async () => {
        for (const file of files) {
          assertWorkbenchScope(scope)
          const asset = await uploadServerAssetFile(file, file.name, { projectId: scope.projectId, ownerNodeId: nodeId })
          assertWorkbenchScope(scope)
          const current = useRFStore.getState().nodes.find(node => node.id === nodeId)
          if (!current) throw new Error('原节点已移除，上传的音频已保留在素材库')
          const refs = h3AudioReferences(current.data)
          if (refs.length >= maximum) throw new Error('参考音频数量已变化，上传素材已保留，请重新选择')
          const url = asset.data?.url
          if (typeof url !== 'string' || !url) throw new Error('上传没有返回音频地址')
          patch([...refs, { url, name: file.name, usage: '' }])
        }
      })().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause))).finally(() => setUploading(false))
    }}>{props => <Button {...props} className="h3-audio-upload" color="mingPurple" variant="light" size="compact-xs" leftSection={<IconUpload className="h3-audio-icon" size={13}/>} disabled={disabled || uploading || references.length >= maximum} loading={uploading}>上传音频</Button>}</FileButton></Group>
    {references.map((ref, index) => <Stack className="h3-audio-item" gap={4} key={`${index}:${ref.url}`}>
      <Group className="h3-audio-item-heading" gap={4} wrap="nowrap"><Text className="h3-audio-name" size="xs" truncate title={ref.name}>{`<Audio ${index + 1}>`} · {ref.name}</Text><ActionIcon className="h3-audio-move" size="xs" variant="subtle" aria-label={`音频${index + 1}前移`} disabled={disabled || uploading || index === 0} onClick={() => move(index, -1)}><IconArrowUp className="h3-audio-icon" size={12}/></ActionIcon><ActionIcon className="h3-audio-move" size="xs" variant="subtle" aria-label={`音频${index + 1}后移`} disabled={disabled || uploading || index === references.length - 1} onClick={() => move(index, 1)}><IconArrowDown className="h3-audio-icon" size={12}/></ActionIcon><ActionIcon className="h3-audio-remove" size="xs" variant="subtle" aria-label={`移除参考音频${index + 1}`} disabled={disabled || uploading} onClick={() => patch(references.filter((_, i) => i !== index))}><IconX className="h3-audio-icon" size={12}/></ActionIcon></Group>
      <audio className="h3-audio-player" controls preload="none" src={ref.url}/>
      <TextInput className="h3-audio-usage" size="xs" aria-label={`音频${index + 1}用途`} placeholder="用途，例如：角色一的声线参考" value={ref.usage} disabled={disabled || uploading} onChange={event => edit(index, { usage: event.currentTarget.value })}/>
    </Stack>)}
    {maximum > 0 && <Select className="h3-audio-existing" size="xs" placeholder="选择画布已有音频" aria-label="选择画布已有音频" data={choices} value={null} disabled={disabled || uploading || references.length >= maximum} comboboxProps={{ withinPortal: true, zIndex: 10300 }} onDropdownOpen={() => setChoices(useRFStore.getState().nodes.filter(node => typeof node.data.audioUrl === 'string' && node.data.audioUrl && !references.some(ref => ref.url === node.data.audioUrl)).map(node => ({ value: node.id, label: String(node.data.label || '未命名音频') })))} nothingFoundMessage="没有其他可用音频，请上传 MP3/WAV" onChange={id => { const node = useRFStore.getState().nodes.find(node => node.id === id); if (node && typeof node.data.audioUrl === 'string') patch([...references, { url: node.data.audioUrl, name: String(node.data.label || '参考音频'), usage: '' }]) }}/>}
    <Text className="h3-audio-help" size="xs" c="dimmed">按这里的顺序对应 Audio 1、2、3；只上传不生成视频。适配提示词依据你填写的用途，不分析音频内容。</Text>
    {(error || references.length > maximum) && <Alert className="h3-audio-error" color="red">{error || '当前工作流不支持这组音频，请切换支持音频的工作流或移除参考'}</Alert>}
  </Stack>
}
