import React from 'react'
import { Button, Group, Text, Textarea } from '@mantine/core'
import { DEFAULT_VIDEO_PROMPT_REPAIR_INSTRUCTION, saveVideoPromptRepairInstruction, useVideoPromptRepairPreferences } from './videoPromptRepairPreferences'

export function VideoPromptRepairSettings(): JSX.Element {
  const saved = useVideoPromptRepairPreferences(state=>state.instruction)
  const [instruction,setInstruction] = React.useState(saved)
  const [error,setError] = React.useState('')
  const [notice,setNotice] = React.useState('')
  return <div className="local-model-settings">
    <div className="settings-section-heading"><h2 className="settings-section-title">miim提示词优化</h2>
      <Text className="settings-section-description" size="sm" c="dimmed">先在这里保存修改要求。视频节点点击“miim优化”后直接执行，成功后自动回填提示词。</Text></div>
    <Textarea className="local-models-field" label="一键优化指令" aria-label="一键优化指令" value={instruction} maxLength={4000} minRows={8} maxRows={14} autosize
      onChange={event=>{setInstruction(event.currentTarget.value);setNotice('')}}/>
    <Text size="xs" c="dimmed" mt="sm">使用miim对话中当前选择的推理模型，自动带入本节点原稿、已有失败原因、视频规格与引用信息；不会重新生成视频。</Text>
    <Group mt="md" gap="sm"><Button className="local-models-primary" color="mingPurple" onClick={()=>{try{saveVideoPromptRepairInstruction(instruction);setError('');setNotice('优化指令已保存。')}catch(cause:unknown){setNotice('');setError(cause instanceof Error?cause.message:String(cause))}}}>保存优化指令</Button>
      <Button className="local-models-secondary" variant="subtle" onClick={()=>{setInstruction(DEFAULT_VIDEO_PROMPT_REPAIR_INSTRUCTION);setNotice('已填入默认指令，保存后生效。')}}>填入默认指令</Button></Group>
    {error && <Text size="sm" c="red" mt="sm" role="alert">{error}</Text>}
    {notice && <Text size="sm" c="dimmed" mt="sm" role="status">{notice}</Text>}
    <Text size="xs" c="dimmed" mt="lg">指令保存在本机浏览器。优化前原稿保留在节点记录中，完成提示提供“撤销”；调用失败或原稿、参考、参数变化时不覆盖。</Text>
  </div>
}
