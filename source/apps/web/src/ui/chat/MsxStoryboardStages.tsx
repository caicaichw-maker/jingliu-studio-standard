import React from 'react'
import { Alert, Button, Group, Modal, NativeSelect, NumberInput, SimpleGrid, Table, Text, TextInput } from '@mantine/core'
import { IconArrowRight, IconAdjustments } from '@tabler/icons-react'
import { msxAspects, msxSettingsSchema, type MsxPreview, type MsxSettings } from '../../../../../packages/schemas/msx-storyboard'
import type { ProductionStyle } from '../../../../../packages/schemas/production-document'
import { NovelVisualStylePicker } from '../creative-guide/NovelVisualStylePicker'

const media: Record<MsxSettings['medium'], { label: string; prompt: string }> = {
  'live-action': { label: '写实（真人电影质感）', prompt: '真人电影质感，自然光源、真实皮肤与织物，有依据的景深及动作惯性。' },
  cg: { label: 'CG（三维动画）', prompt: '三维动画，清楚的体积与材质、自然的全局照明、可读的空间纵深和有重量的运动。' },
  '2d': { label: '二维动画', prompt: '二维动画，轮廓、色块、光影形状与逐帧运动清楚，场景与人物绘制统一。' },
  cel: { label: '三渲二', prompt: '三维构型与透视，配合二维线条、分层色块和统一的卡通光影。' },
}
const number = (input: string | number) => typeof input === 'number' ? input : Number(input)

export function MsxSetupModal({ initial, busy, onClose, onConfirm }: {
  initial?: MsxSettings
  busy: boolean
  onClose: () => void
  onConfirm: (settings: MsxSettings, step: 'preview' | 'creation') => Promise<void>
}): JSX.Element {
  const [language, setLanguage] = React.useState(initial?.language ?? '普通话')
  const [timingMode, setTimingMode] = React.useState<MsxSettings['timing']['mode']>(initial?.timing.mode ?? 'natural')
  const [timingStart, setTimingStart] = React.useState<number | string>(initial?.timing.mode === 'range' ? initial.timing.min : initial?.timing.mode === 'fixed' ? initial.timing.seconds : '')
  const [timingEnd, setTimingEnd] = React.useState<number | string>(initial?.timing.mode === 'range' ? initial.timing.max : '')
  const [pace, setPace] = React.useState(initial?.pace ?? 'standard')
  const [medium, setMedium] = React.useState<MsxSettings['medium']>(initial?.medium ?? 'live-action')
  const [aspect, setAspect] = React.useState(initial?.aspect ?? '16:9')
  const [segmentLimit, setSegmentLimit] = React.useState(initial?.segmentLimit === null ? 'none' : initial?.segmentLimit === 15 ? '15'
    : initial?.segmentLimit && initial.segmentLimit !== 30 ? 'custom' : '30')
  const [customLimit, setCustomLimit] = React.useState<number | string>(initial?.segmentLimit ?? '')
  const [promptFormat, setPromptFormat] = React.useState(initial?.promptFormat ?? 'general')
  const [style, setStyle] = React.useState<ProductionStyle | null>(initial?.style.styleId.startsWith('msx-medium-') ? null : initial?.style ?? null)
  const [step, setStep] = React.useState<'preview' | 'creation'>('preview')
  const [error, setError] = React.useState('')

  const confirm = async () => {
    const choice = media[medium]
    const settings = msxSettingsSchema.safeParse({
      language, pace, medium, aspect, promptFormat,
      style: style ?? { styleId: `msx-medium-${medium}`, styleName: choice.label, stylePrompt: choice.prompt, referenceImageUrl: null },
      timing: timingMode === 'fixed' ? { mode: 'fixed', seconds: number(timingStart) }
        : timingMode === 'range' ? { mode: 'range', min: number(timingStart), max: number(timingEnd) } : { mode: 'natural' },
      segmentLimit: segmentLimit === 'none' ? null : segmentLimit === 'custom' ? number(customLimit) : Number(segmentLimit),
    })
    if (!settings.success) { setError('请核对语言、时长和单段上限。范围下限须小于或等于上限。'); return }
    setError('')
    try { await onConfirm(settings.data, step) }
    catch (error: unknown) { setError(error instanceof Error ? error.message : String(error)) }
  }

  return <Modal opened onClose={onClose} title="MSX 开拍设置" size="lg" centered closeOnClickOutside={!busy} closeOnEscape={!busy} withCloseButton={!busy}
    closeButtonProps={{ 'aria-label': '关闭开拍设置' }}>
    <form onSubmit={event => { event.preventDefault(); if (!busy) void confirm() }}>
      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
        <TextInput label="成片发声语言" description="填写其他语种即授权翻译发声词" value={language} onChange={event => setLanguage(event.currentTarget.value)} maxLength={80} disabled={busy}/>
        <NativeSelect label="全片时长" data={[{ value: 'natural', label: '按内容定时' }, { value: 'fixed', label: '固定总时长' }, { value: 'range', label: '时长范围' }]}
          value={timingMode} onChange={event => setTimingMode(event.currentTarget.value as MsxSettings['timing']['mode'])} disabled={busy}/>
        {timingMode !== 'natural' && <NumberInput label={timingMode === 'fixed' ? '总时长（秒）' : '最短时长（秒）'} value={timingStart} onChange={setTimingStart} min={0.001} max={18000} disabled={busy}/>}
        {timingMode === 'range' && <NumberInput label="最长时长（秒）" value={timingEnd} onChange={setTimingEnd} min={0.001} max={18000} disabled={busy}/>}
        <NativeSelect label="节奏" data={[{ value: 'compact', label: '紧凑' }, { value: 'standard', label: '标准' }, { value: 'relaxed', label: '舒缓' }]}
          value={pace} onChange={event => setPace(event.currentTarget.value as MsxSettings['pace'])} disabled={busy}/>
        <NativeSelect label="视觉方向" data={Object.entries(media).map(([value, item]) => ({ value, label: item.label }))}
          value={medium} onChange={event => { setMedium(event.currentTarget.value as MsxSettings['medium']); setStyle(null) }} disabled={busy}/>
        <NativeSelect label="成片画幅" data={[...msxAspects]} value={aspect} onChange={event => setAspect(event.currentTarget.value as MsxSettings['aspect'])} disabled={busy}/>
        <NativeSelect label="每段上限" description="实际开拍时长按剧情确定" data={[{ value: '30', label: '每份最长 30 秒' }, { value: '15', label: '每份最长 15 秒' }, { value: 'none', label: '不分段' }, { value: 'custom', label: '自定义' }]}
          value={segmentLimit} onChange={event => setSegmentLimit(event.currentTarget.value)} disabled={busy}/>
        {segmentLimit === 'custom' && <NumberInput label="每段最多多少秒" value={customLimit} onChange={setCustomLimit} min={1} max={120} allowDecimal={false} disabled={busy}/>}
        <NativeSelect label="提示词写法" data={[{ value: 'general', label: '通用' }, { value: 'seedance-2.0', label: 'Seedance 2.0 · 镜序' }, { value: 'seedance-2.5', label: 'Seedance 2.5 · 整数秒' }]}
          value={promptFormat} onChange={event => setPromptFormat(event.currentTarget.value as MsxSettings['promptFormat'])} disabled={busy}/>
        <NativeSelect label="处理方式" data={[{ value: 'preview', label: '先看时间总览' }, { value: 'creation', label: '直接出完整版' }]}
          value={step} onChange={event => setStep(event.currentTarget.value as 'preview' | 'creation')} disabled={busy}/>
      </SimpleGrid>
      <div style={{ marginTop: 'var(--mantine-spacing-sm)' }}>
        <NovelVisualStylePicker compact value={style} onChange={setStyle} disabled={busy} emptyLabel={media[medium].label}/>
      </div>
      {error && <Alert mt="sm" color="red" role="alert">{error}</Alert>}
      <Group justify="flex-end" mt="md">
        <Button type="button" variant="default" onClick={onClose} disabled={busy}>取消</Button>
        <Button type="submit" loading={busy} rightSection={<IconArrowRight size={16}/>}>
          {step === 'preview' ? '确认并生成预览' : '确认并生成完整版'}
        </Button>
      </Group>
    </form>
  </Modal>
}

const clock = (ms: number) => {
  const min = Math.floor(ms / 60000)
  const seconds = Math.floor(ms / 1000) % 60
  const fraction = ms % 1000 ? `.${String(ms % 1000).padStart(3, '0').replace(/0+$/, '')}` : ''
  return `${String(min).padStart(2, '0')}:${String(seconds).padStart(2, '0')}${fraction}`
}

export function MsxPreviewCard({ preview, disabled, disabledReason, onConfirm, onChangeSettings }: {
  preview: MsxPreview
  disabled: boolean
  disabledReason?: string
  onConfirm: () => void
  onChangeSettings: () => void
}): JSX.Element {
  const last = preview.rows.at(-1)!
  return <section className="tc-screenplay-next" aria-label="MSX 时间总览">
    <Text fw={600} size="sm">时间总览</Text>
    <Text size="xs" c="dimmed" mb="sm">{preview.title} · {last.segment} 段 · {preview.rows.length} 镜 · 计划 {last.endMs / 1000} 秒</Text>
    <Table.ScrollContainer minWidth={334}>
      <Table highlightOnHover verticalSpacing="xs" horizontalSpacing="xs">
        <Table.Thead><Table.Tr>{['分镜号', '时间', '镜长', '画面重点'].map(label => <Table.Th key={label}>{label}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{preview.rows.map(row => <Table.Tr key={`${row.segment}-${row.shot}`}>
          <Table.Td>{row.segment}-{row.shot}</Table.Td>
          <Table.Td>{clock(row.startMs)}–{clock(row.endMs)}</Table.Td>
          <Table.Td>{(row.endMs - row.startMs) / 1000} 秒</Table.Td>
          <Table.Td>{row.focus}</Table.Td>
        </Table.Tr>)}</Table.Tbody>
      </Table>
    </Table.ScrollContainer>
    {disabled && disabledReason && <Text size="xs" c="dimmed" mt="sm" role="status">{disabledReason}</Text>}
    <Group mt="sm">
      <Button variant="light" disabled={disabled} rightSection={<IconArrowRight size={16}/>} onClick={onConfirm}>确认预览，出完整分镜</Button>
      <Button variant="default" disabled={disabled} leftSection={<IconAdjustments size={16}/>} onClick={onChangeSettings}>修改开拍设置</Button>
    </Group>
  </section>
}
