import React from 'react'
import './SourceInputKindFields.css'
import { SegmentedControl, Text } from '@mantine/core'
export type SourceInputKind = 'novel' | 'script'
export function SourceInputKindFields({ value, disabled, onChange }: { value: SourceInputKind; disabled: boolean; onChange: (value: SourceInputKind) => void }): JSX.Element {
  return <div className="ming-source-input-kind">
    <Text size="xs" fw={600} mb={6}>你提供的内容</Text>
    <SegmentedControl className="ming-source-input-kind__options" fullWidth color="mingPurple" aria-label="内容类型" value={value} disabled={disabled} onChange={kind=>{if(kind==='novel'||kind==='script')onChange(kind)}} data={[{value:'novel',label:'小说，需要改编'},{value:'script',label:'已有剧本，直接使用'}]}/>
    {value==='script'&&<Text size="xs" c="dimmed" mt={6}>保留原稿，跳过小说改编。后续资产与分镜按所选视频模型和画风制作。</Text>}
  </div>
}
