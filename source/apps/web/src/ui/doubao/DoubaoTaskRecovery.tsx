import React from 'react'
import { useDoubaoCanvasId } from './doubaoCanvasScope'
import { Button, Group } from '@mantine/core'
import type { DoubaoTransfer } from './doubaoApi'
import { canCancelTransfer, needsRetryAcknowledgement, transferLabel } from './doubaoPresentation'
import { accountAction } from './DoubaoAccounts'
import { doubaoState, useDoubao } from './useDoubao'
import { useUIStore } from '../uiStore'

export function DoubaoRetryAction({ task, disabled }: { task: DoubaoTransfer; disabled: boolean }): JSX.Element | null {
  if (!needsRetryAcknowledgement(task)) return null
  return <Button className="db-primary-action" variant="filled" size="compact-sm" disabled={disabled} onClick={() => {
    void accountAction(() => doubaoState.operate('allow-retry', { id: task.id, target: task.target, confirmedNotGenerated: true }))
  }}>已确认未生成，允许重试</Button>
}

/** Task actions follow the actual desktop receipt, including errors and cancelled submissions. */
export function DoubaoNodeTaskActions({ nodeId, transferId, disabled }: { nodeId: string; transferId: unknown; disabled: boolean }): JSX.Element | null {
  const { status, connected, busy } = useDoubao()
  const projectId = useUIStore(state => state.currentChapter?.projectId || state.currentProject?.id)
  const flowId = useDoubaoCanvasId()
  const tasks = status?.transfers.filter(task => task.target.projectId === projectId && task.target.episodeId === flowId
    && task.target.shotId === nodeId && !task.supersededBy) || []
  const task = typeof transferId === 'string' && transferId ? tasks.find(task => task.id === transferId) : tasks[0]
  if (!task || !canCancelTransfer(task) && !needsRetryAcknowledgement(task)) return null
  const unavailable = disabled || !connected || busy
  return <div className="production-doubao-task" aria-label="当前分镜豆包任务">
    <p role="status">{task.accountName || '原账号'} · {connected ? transferLabel(task) : '状态未知'}</p>
    {task.phase === 'cancelled' && <p>本机交接已取消。若豆包明确拒绝或未生成，请解除占用后再生成。</p>}
    <Group gap={6}>
      {canCancelTransfer(task) && <Button variant="subtle" color="red" size="compact-sm" disabled={unavailable}
        onClick={() => { void accountAction(() => doubaoState.operate('cancel', { id: task.id })) }}>取消本机交接</Button>}
      <DoubaoRetryAction task={task} disabled={unavailable}/>
    </Group>
  </div>
}
