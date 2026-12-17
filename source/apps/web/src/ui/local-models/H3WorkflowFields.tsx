import React from 'react'
import { Accordion, Group, NumberInput, Select, Stack, Switch, TagsInput, Text, TextInput } from '@mantine/core'
import { normalizeH3WorkflowId, type H3WorkflowConfig, type H3WorkflowPreset } from '../../../../../packages/local-models/src/h3-workflow-config.mjs'
import type { ModelConnectionDraft } from './modelConnectionsApi'
import { modelSettingsComboboxProps, modelSettingsComboboxClasses } from './modelSettingsAppearance'

const emptyConfig = (): H3WorkflowConfig => ({ inputFormat: 'h3-multiref-v1', maxDuration: 15, minImages: 1, maxImages: 9, maxAudios: 0, resolutionValues: [], supportsSeed: false })

export function H3WorkflowFields({ draft, presets, disabled, onChange }: { draft: ModelConnectionDraft; presets: H3WorkflowPreset[]; disabled: boolean; onChange: (draft: ModelConnectionDraft) => void }): JSX.Element {
  const [manual, setManual] = React.useState(false)
  const preset = presets.find(item => item.id === draft.model)
  const config = draft.meta?.h3Workflow ?? preset?.config ?? emptyConfig()
  const update = (patch: Partial<H3WorkflowConfig>) => onChange({ ...draft, meta: { h3Workflow: { ...config, ...patch } } })
  const selectPreset = (id: string | null) => {
    if (id === '__manual__') { setManual(true); onChange({ ...draft, model: '', meta: { h3Workflow: emptyConfig() } }); return }
    const selected = presets.find(item => item.id === id)
    if (selected) { setManual(false); onChange({ ...draft, model: selected.id, meta: { h3Workflow: selected.config } }) }
  }
  return <Stack className="local-models-h3-workflow" gap="xs">
    <Select className="local-models-field local-models-workflow" label="工作流" comboboxProps={modelSettingsComboboxProps} classNames={modelSettingsComboboxClasses} data={[...presets.map(item => ({ value: item.id, label: item.label })), { value: '__manual__', label: '手动添加 H3 工作流' }]} value={!manual && preset ? preset.id : '__manual__'} allowDeselect={false} disabled={disabled} onChange={selectPreset}/>
    <TextInput className="local-models-field" label="工作流 ID" description="可粘贴 ID、完整提交链接或 /api/v1 开头的路径，保存时自动提取 ID。" value={draft.model} disabled={disabled} onChange={event => { setManual(true); onChange({ ...draft, model: event.currentTarget.value, meta: { h3Workflow: preset ? emptyConfig() : config } }) }} onBlur={() => {
      try { const model = normalizeH3WorkflowId(draft.model); if (model === draft.model && !manual) return; const selected = presets.find(item => item.id === model); onChange({ ...draft, model, meta: { h3Workflow: selected?.config ?? config } }); if (selected) setManual(false) } catch { /* The save action displays the precise validation error. */ }
    }}/>
    {preset && !manual ? <Text className="local-models-connection-help" size="xs" c="dimmed">{config.minImages}–{config.maxImages} 张图 · 最多 {config.maxAudios} 段音频 · 1–{config.maxDuration} 秒 · {config.resolutionValues.join(' / ')}</Text> : null}
    <Accordion className="local-models-workflow-specs" defaultValue={!preset || manual ? 'specs' : null} key={`${preset?.id ?? 'manual'}:${manual}`}><Accordion.Item className="local-models-workflow-specs-item" value="specs"><Accordion.Control className="local-models-workflow-specs-control">工作流规格{!preset || manual ? '（请按 API 文档填写）' : '（可查看或调整）'}</Accordion.Control><Accordion.Panel className="local-models-workflow-specs-panel">
      <Stack className="local-models-workflow-inputs" gap="xs">
        <Group className="local-models-workflow-counts" grow>
          <NumberInput className="local-models-field" label="最长视频秒数" min={1} max={120} allowDecimal={false} value={config.maxDuration} disabled={disabled} onChange={value => update({ maxDuration: Number(value) })}/>
          <NumberInput className="local-models-field" label="最多参考音频" min={0} max={3} allowDecimal={false} value={config.maxAudios} disabled={disabled} onChange={value => update({ maxAudios: Number(value) })}/>
        </Group>
        <Group className="local-models-workflow-counts" grow>
          <NumberInput className="local-models-field" label="最少参考图片" min={1} max={9} allowDecimal={false} value={config.minImages} disabled={disabled} onChange={value => update({ minImages: Number(value) })}/>
          <NumberInput className="local-models-field" label="最多参考图片" min={1} max={9} allowDecimal={false} value={config.maxImages} disabled={disabled} onChange={value => update({ maxImages: Number(value) })}/>
        </Group>
        <TagsInput className="local-models-field" label="分辨率枚举" description="逐项填写文档原值后按回车，例如 768p横、768p竖。" comboboxProps={modelSettingsComboboxProps} value={config.resolutionValues} disabled={disabled} onChange={resolutionValues => update({ resolutionValues })}/>
        <Switch className="local-models-enabled" color="mingPurple" label="此工作流支持 seed 参数" checked={config.supportsSeed} disabled={disabled} onChange={event => update({ supportsSeed: event.currentTarget.checked })}/>
      </Stack>
    </Accordion.Panel></Accordion.Item></Accordion>
    <Text className="local-models-connection-help" size="xs" c="dimmed">手动接入适用于 prompt、duration、resolution、ref_image_0…8、ref_audio_0…2 格式，且接受图片/音频 Base64 的 H3 工作流。添加后会作为独立视频模型显示。</Text>
  </Stack>
}
