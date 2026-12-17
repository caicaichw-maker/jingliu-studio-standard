import { Button, Text } from '@mantine/core'
import { IconArrowRight } from '@tabler/icons-react'

export function ScreenplayNextStep({ disabled, onContinue, replica = false }: { disabled: boolean; onContinue: () => void; replica?: boolean }): JSX.Element {
  return <section className="tc-screenplay-next" aria-label={replica?'复刻拆解下一步':'剧本下一步'}>
    <Text fw={600} size="sm">下一步：提取资产与生成分镜 JSON</Text>
    <Text size="xs" c="dimmed">{replica ? '把完整拆解、替换要求和素材来源带入新对话，可修改确认后再发送。第二步不会重新请求原片理解。' : '把本集剧本带入新对话，再点发送。续集会自动读取当前项目的前集资料和已有资产。'}</Text>
    <Button mt="sm" variant="light" rightSection={<IconArrowRight size={16}/>} disabled={disabled} onClick={onContinue}>{replica ? '复制拆解并新建分镜对话' : '复制剧本并新建分镜对话'}</Button>
  </section>
}
