import React, { useId } from 'react'
import { SegmentedControl, Text } from '@mantine/core'
import type { NovelAdaptationMode } from '../../../../../packages/schemas/novel-authoring'
import './NovelAdaptationModeFields.css'

export function NovelAdaptationModeFields({ value, disabled, onChange }: { value: NovelAdaptationMode; disabled: boolean; onChange: (value: NovelAdaptationMode) => void }): JSX.Element {
  const descriptionId = useId()
  return <div className="ming-novel-adaptation-mode">
    <Text size="xs" fw={600} mb={6}>小说改编方式</Text>
    <SegmentedControl fullWidth color="mingPurple" aria-label="小说改编方式" aria-describedby={descriptionId} value={value} disabled={disabled}
      data={[{ value: 'faithful', label: '忠实改编' }, { value: 'reconstruct', label: '允许重构' }]}
      onChange={mode => { if (mode === 'faithful' || mode === 'reconstruct') onChange(mode) }}/>
    <Text id={descriptionId} size="xs" c="dimmed" mt={6}>{value === 'faithful' ? '保留主要情节、人物关系和结局，转成剧本表达。' : '允许调整剧情、结构和对白，使故事更适合短剧。'}</Text>
  </div>
}
