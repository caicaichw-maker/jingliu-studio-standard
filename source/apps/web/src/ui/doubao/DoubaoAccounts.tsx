import React from 'react'
import { Button, Group } from '@mantine/core'
import type { DoubaoAccount } from './doubaoApi'
import { DoubaoAccountForm } from './DoubaoAccountForm'
import { DOUBAO_AUTO_ACCOUNT, effectiveDoubaoAccountSelection } from './doubaoAccountSelection'
import { accountLabel, accountActivity } from './doubaoPresentation'
import { doubaoState, useDoubao } from './useDoubao'
import { DoubaoQuotaEditor } from './DoubaoQuotaEditor'

// Errors are recorded once in the shared state and displayed by each visible surface.
export async function accountAction(action: () => Promise<void>): Promise<void> {
  try { await action() } catch { /* The shared operation has retained the actual failure. */ }
}

export function DoubaoAccountDetails({ account, projectId, taskCount }: {
  account: DoubaoAccount; projectId: string; taskCount: number
}): JSX.Element {
  const { connected, busy, selectedByProject } = useDoubao()
  const selected = selectedByProject[projectId] === account.id
  return <div className="db-account-details">
    <h3>{account.nickname || account.name}</h3>
    {account.nickname && <p>{account.name}</p>}
    <p>{accountLabel(account, connected)}</p>
    <dl className="db-facts">
      <div><dt>本项目处理中</dt><dd>{connected ? `${taskCount} 条` : '状态未知'}</dd></div>
      <div><dt>今日已用</dt><dd>{connected ? `${account.usedToday} / ${account.dailyLimit} 次` : '状态未知'}</dd></div>
      <div><dt>待结果预留</dt><dd>{connected ? `${account.reserved} 次` : '状态未知'}</dd></div>
    </dl>
    <p className="db-secondary">提交后先预留，视频成功后计入已用。明确未生成时，确认后释放预留；平台实际额度以豆包为准。</p>
    {account.message && <p>{account.message}</p>}
    <Group gap={8}>
      <Button className="db-primary-action" variant="filled" size="compact-sm" disabled={!connected || busy} onClick={() => { void accountAction(() => doubaoState.operate('open', { id: account.id })) }}>打开独立豆包窗口</Button>
      <Button variant="subtle" size="compact-sm" disabled={!connected || busy} onClick={() => { void accountAction(() => doubaoState.operate('confirm', { id: account.id })) }}>确认登录</Button>
    </Group>
    <Group gap={8} mt="sm">
      <Button className={selected ? undefined : 'db-primary-action'} variant={selected ? 'light' : 'filled'} size="compact-sm" disabled={!projectId || !account.enabled || !connected || busy || selected} onClick={() => doubaoState.select(projectId, account.id)}>{selected ? '已选为本项目提交账号' : '选择此账号'}</Button>
      <Button variant="subtle" size="compact-sm" disabled={!connected || busy} onClick={() => { void accountAction(() => doubaoState.operate('accounts', { id: account.id, enabled: !account.enabled })) }}>{account.enabled ? '停用账号' : '启用账号'}</Button>
    </Group>
    <DoubaoQuotaEditor key={account.id} account={account}/>
  </div>
}

export function DoubaoAccounts({ projectId, autoFocus = false }: { projectId: string; autoFocus?: boolean }): JSX.Element {
  const { status, connected, busy, selectedByProject } = useDoubao()
  const [adding, setAdding] = React.useState(autoFocus)
  const [detailId, setDetailId] = React.useState('')
  const [created, setCreated] = React.useState('')
  const selection = effectiveDoubaoAccountSelection(selectedByProject[projectId])
  const detail = status?.accounts.find(account => account.id === (detailId || selection))
  const activity = accountActivity(status?.transfers || [], projectId)
  return <div className="db-accounts-layout">
    <section className="db-accounts-directory" aria-label="豆包账号列表">
      <div className="db-directory-heading"><h3 className="db-section-heading">我的账号 <span className="db-secondary">{status?.accounts.length ?? '—'}</span></h3><Button className="db-add-trigger" size="compact-sm" variant="subtle" onClick={() => { setAdding(true); setCreated('') }}>添加账号</Button></div>
      <button className="db-account-row db-auto-row" type="button" aria-pressed={selection === DOUBAO_AUTO_ACCOUNT} disabled={!projectId || busy} onClick={() => { doubaoState.select(projectId, DOUBAO_AUTO_ACCOUNT); setAdding(false); setDetailId('') }}><strong className="db-account-title">自动分配账号</strong><span className="db-account-subtitle">按可用状态和本机额度轮流分配</span></button>
      <div className="db-account-list">
        {status?.accounts.map(account => <div className="db-account-directory-row" data-selected={detail?.id === account.id} key={account.id}>
          <button type="button" className="db-account-select" aria-label={`查看账号设置：${account.nickname || account.name}`} onClick={() => { setDetailId(account.id); setAdding(false); setCreated('') }}>
            <strong className="db-account-title">{account.nickname || account.name}</strong>
            <span className="db-account-subtitle">{accountLabel(account, connected)}</span>
            <span className="db-account-subtitle">{connected ? `本机今日 ${account.usedToday}/${account.dailyLimit} · 预留 ${account.reserved}` : '本机次数状态未知'}</span>
          </button>
          <Button className="db-primary-action" variant="filled" size="compact-xs" aria-label={`打开${account.nickname || account.name}的浏览器`} disabled={!connected || busy} onClick={() => { void accountAction(() => doubaoState.operate('open', { id: account.id })) }}>打开浏览器</Button>
        </div>)}
        {connected && status?.accounts.length === 0 && <p className="db-secondary">尚未添加豆包账号。点击添加账号，创建独立登录窗口。</p>}
      </div>
    </section>
    <section className="db-accounts-editor" aria-label={adding ? '添加豆包账号表单' : '账号设置'}>
      {created && <p className="db-success-message" role="status">{created}</p>}
      {adding || (connected && status?.accounts.length === 0) ? <DoubaoAccountForm autoFocus={autoFocus || adding} onCreated={account => { setAdding(false); setDetailId(account.id); setCreated(`已添加账号「${account.name}」，请打开该账号窗口登录。`) }} /> : detail ? <DoubaoAccountDetails account={detail} projectId={projectId} taskCount={activity.get(detail.id) || 0} /> : <div className="db-account-intro"><h3 className="db-section-heading">{selection === DOUBAO_AUTO_ACCOUNT ? '已启用自动分配' : '选择生成账号'}</h3><p className="db-secondary">选择顶部的自动分配，生成时会从已启用、有本机剩余额度的可用账号中分配；选择具体账号后，仅使用该账号。</p><p className="db-secondary">每个账号使用独立浏览器窗口。点击左侧账号可查看登录状态和管理窗口。</p></div>}
    </section>
  </div>
}
