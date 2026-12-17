import React from 'react'
import { Button, Group } from '@mantine/core'
import { projectTransfers, transferLabel, canCancelTransfer, canRetryReturn, canContinueTransfer } from './doubaoPresentation'
import { useDoubao, doubaoState } from './useDoubao'
import { accountAction } from './DoubaoAccounts'
import { DoubaoRetryAction } from './DoubaoTaskRecovery'

export function DoubaoTasks({ projectId, flowId }: { projectId: string; flowId: string }): JSX.Element {
  const { status, connected, busy } = useDoubao()
  const tasks = projectTransfers(status?.transfers || [], projectId)
  return <div className="db-tasks">
    <p className="db-secondary">本项目最近的交接记录。关闭面板不影响正在运行的任务。</p>
    {!projectId && <p>请先打开项目，查看该项目的豆包任务。</p>}
    {projectId && connected && tasks.length === 0 && <p>本项目暂无豆包任务。</p>}
    {!connected && status && <p>以下为上次取得的记录，当前状态未知。</p>}
    {tasks.map(task => <article className="db-task" key={task.id}>
      <div className="db-task-heading"><strong>{task.title}</strong><span>{connected ? transferLabel(task) : '状态未知'}</span></div>
      <p>{task.accountName || '原账号'}{task.target.episodeId !== flowId ? ' · 本项目其他画布' : ' · 当前画布'}</p>
      {task.error && <p className="db-task-error">{task.error}</p>}
      {task.warning && <p className="db-task-warning">{task.warning}</p>}
      {task.progress && <p>{task.progress}</p>}
      {(task.uncertainSubmission || task.submittedAt) && task.phase !== 'completed' && <p className="db-secondary">请在原账号核对平台结果，勿重复提交。本机取消不能撤回平台任务。</p>}
      <Group gap={6}>
        {status && canContinueTransfer(task, status) && <Button className="db-primary-action" variant="filled" size="compact-sm" disabled={!connected || busy} onClick={() => { void accountAction(() => doubaoState.operate('retry', { id: task.accountId, transferId: task.id, kind: 'continue' })) }}>继续发送</Button>}
        {task.video && <a href={task.video} target="_blank" rel="noreferrer">查看已保存视频</a>}
        {task.accountId && <Button variant="subtle" size="compact-xs" disabled={!connected || busy || !status?.accounts.some(account => account.id === task.accountId)} onClick={() => { void accountAction(() => doubaoState.operate('open', { id: task.accountId })) }}>打开原账号核对</Button>}
        {canCancelTransfer(task) && <Button variant="subtle" color="red" size="compact-xs" disabled={!connected || busy} onClick={() => { void accountAction(() => doubaoState.operate('cancel', { id: task.id })) }}>取消本机交接</Button>}
        <DoubaoRetryAction task={task} disabled={!connected || busy}/>
        {status && canRetryReturn(task, status) && <Button className="db-primary-action" variant="filled" size="compact-xs" disabled={!connected || busy} onClick={() => { void accountAction(() => doubaoState.operate('retry', { id: task.accountId, transferId: task.id, kind: 'return' })) }}>重试原视频回传</Button>}
      </Group>
      {task.retryAllowed && <p className="db-secondary">已解除本机占用。请回到原分镜，手动生成修改后的提示词。</p>}
      {status && canContinueTransfer(task, status) && <p className="db-secondary">完成版权确认或登录后继续原任务；已送达的图片和提示词不会重新发送。</p>}
      <details><summary>任务回执</summary><p>任务编号：{task.id}</p><p>画布：{task.target.episodeId}</p><p>节点：{task.target.shotId}</p></details>
    </article>)}
  </div>
}
