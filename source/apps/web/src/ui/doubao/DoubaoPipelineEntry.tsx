import { ActionIcon, Tooltip } from '@mantine/core'
import { useDoubao } from './useDoubao'
import { useUIStore } from '../uiStore'
import { DOUBAO_AUTO_ACCOUNT, effectiveDoubaoAccountSelection } from './doubaoAccountSelection'
import './doubao.css'

/** 制作工作台中的账号入口，显示当前账号并打开内置豆包浏览器。 */
export function DoubaoPipelineEntry({ onOpen }: { onOpen: () => void }): JSX.Element {
  const { status, connected, selectedByProject } = useDoubao()
  const projectId = useUIStore((state) => String(state.currentProject?.id || '').trim())
  const selected = status?.accounts.find((account) => account.id === selectedByProject[projectId])
  const initial = Array.from(selected?.nickname || selected?.name || '豆')[0] || '豆'
  const automatic = effectiveDoubaoAccountSelection(selectedByProject[projectId]) === DOUBAO_AUTO_ACCOUNT
  return <Tooltip label={selected ? `豆包浏览器 · ${selected.nickname || selected.name}` : automatic ? '豆包浏览器 · 自动分配' : '豆包浏览器'} withArrow>
    <ActionIcon
      className="db-pipeline-entry"
      variant="subtle"
      size={32}
      radius="xl"
      aria-label="豆包浏览器"
      onClick={onOpen}
    >
      <span className="db-pipeline-entry__avatar">{initial}</span>
      <i className={`db-dot ${connected ? 'success' : 'unknown'}`} />
    </ActionIcon>
  </Tooltip>
}
