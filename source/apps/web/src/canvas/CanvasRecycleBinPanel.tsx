import React from 'react'
import { ActionIcon, Button, Modal, Stack, Text, Group, ScrollArea, Tooltip } from '@mantine/core'
import { IconTrash, IconRestore } from '@tabler/icons-react'
import { useRFStore } from './store'
import { useUIStore } from '../ui/uiStore'
import { toast } from '../ui/toast'
import { readRecycleBin, RECYCLE_CHANGED, type RecycledGraph } from './canvasRecycleBin'

export function CanvasRecycleBin() {
  const [opened, setOpened] = React.useState(false)
  const [entries, setEntries] = React.useState<RecycledGraph[]>([])
  const [error, setError] = React.useState('')
  const resource = useRFStore(s => s.graphProvenanceKey)
  const viewOnly = useUIStore(s => s.viewOnly)
  React.useEffect(() => {
    if (!opened) return
    const refresh = () => {
      try { setEntries(readRecycleBin().filter(e => e.resource === resource)); setError('') }
      catch (err) { setError(err instanceof Error ? err.message : '读取回收站失败') }
    }
    refresh()
    window.addEventListener(RECYCLE_CHANGED, refresh)
    window.addEventListener('storage', refresh)
    return () => { window.removeEventListener(RECYCLE_CHANGED, refresh); window.removeEventListener('storage', refresh) }
  }, [opened, resource])
  if (viewOnly) return null
  return <>
    <Tooltip label="画布回收站" position="top"><ActionIcon size={34} variant="subtle" color="gray" aria-label="画布回收站" onClick={() => setOpened(true)}><IconTrash size={18}/></ActionIcon></Tooltip>
    <Modal opened={opened} onClose={() => setOpened(false)} title="画布回收站" size="lg" centered>
      <Text size="sm" c="dimmed" mb="md">当前画布删除的节点和连线保存在本机。恢复不会覆盖现有节点，也不会重新提交生成任务。恢复记录保留，便于分批找回连线。</Text>
      {error ? <Text c="red">{error}</Text> : <ScrollArea.Autosize mah="55vh"><Stack gap="md">
        {!entries.length && <Text c="dimmed" py="xl" ta="center">暂无删除记录。启用回收站后的删除会保存在这里。</Text>}
        {entries.map(entry => <Group key={entry.id} justify="space-between" wrap="nowrap" align="center">
          <div style={{ minWidth: 0 }}><Text size="sm" lineClamp={2}>{entry.nodes.length ? entry.nodes.map(n => String(n.data?.label || n.id)).join('、') : '连线'}</Text>
            <Text size="xs" c="dimmed">{new Date(entry.deletedAt).toLocaleString()} · {entry.nodes.length} 个节点 / {entry.edges.length} 条连线</Text></div>
          <Button size="xs" variant="light" leftSection={<IconRestore size={14}/>} style={{ flexShrink: 0 }} onClick={() => {
            try {
              const before = useRFStore.getState()
              const count = before.nodes.length + before.edges.length
              before.restoreRecycledGraph(entry.id)
              const after = useRFStore.getState()
              toast(after.nodes.length + after.edges.length > count ? '已恢复可用的节点和连线；缺失端点的连线可稍后再次恢复' : '内容已在画布中，或所属分组、连线端点尚未恢复', 'info')
            } catch (err) { toast(err instanceof Error ? err.message : '恢复失败', 'error') }
          }}>恢复</Button>
        </Group>)}
      </Stack></ScrollArea.Autosize>}
    </Modal>
  </>
}
