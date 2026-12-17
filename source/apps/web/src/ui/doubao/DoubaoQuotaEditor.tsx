import React from 'react'
import { Button, Group, NumberInput, Stack } from '@mantine/core'
import type { DoubaoAccount } from './doubaoApi'
import { doubaoState, useDoubao } from './useDoubao'

export function DoubaoQuotaEditor({ account }: { account: DoubaoAccount }): JSX.Element {
  const { connected, busy } = useDoubao()
  const [limit, setLimit] = React.useState<string | number>(account.baseDailyLimit ?? account.dailyLimit)
  const [used, setUsed] = React.useState<string | number>(account.usedToday)
  const [dirty, setDirty] = React.useState(false), [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState(''), [message, setMessage] = React.useState('')
  const pending = React.useRef(false)
  React.useEffect(() => { if (!dirty) { setLimit(account.baseDailyLimit ?? account.dailyLimit); setUsed(account.usedToday) } }, [account.baseDailyLimit, account.dailyLimit, account.usedToday, dirty])
  const valid = (value: string | number) => value !== '' && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 1000
  return <form className="db-quota-editor" onSubmit={event => {
    event.preventDefault(); if (pending.current) return
    setError(''); setMessage('')
    if (!valid(limit) || !valid(used)) { setError('每日上限和今日已用须为 0–1000 的整数。'); return }
    pending.current = true; setSaving(true)
    void (async () => {
      try {
        await doubaoState.operate('accounts', { id: account.id, dailyLimit: Number(limit), usedToday: Number(used) })
        const receipt = doubaoState.store.getState().status?.accounts.find(item => item.id === account.id)
        if (!receipt || (receipt.baseDailyLimit ?? receipt.dailyLimit) !== Number(limit) || receipt.usedToday !== Number(used)) throw new Error('未取得额度校正回执，请刷新核对')
        setDirty(false); setMessage('本机用量已校正。')
      } catch (error: unknown) { setError(error instanceof Error ? error.message : String(error)) }
      finally { pending.current = false; setSaving(false) }
    })()
  }}>
    <Stack gap="sm"><h4 className="db-section-heading">手动校正额度</h4>
      <p className="db-secondary">每个账号默认每天 2 次。按豆包实际用量填写今日已用；正在处理的预留不会被清除。</p>
      <Group grow align="flex-start"><NumberInput label="每日上限" min={0} max={1000} allowDecimal={false} value={limit} disabled={!connected || busy} onChange={value => { setLimit(value); setDirty(true); setMessage('') }}/>
        <NumberInput label="今日已用" min={0} max={1000} allowDecimal={false} value={used} disabled={!connected || busy} onChange={value => { setUsed(value); setDirty(true); setMessage('') }}/></Group>
      <p className="db-secondary">本机可用：{connected ? Math.max(0, Number(limit) + (account.todayExtra ?? 0) - Number(used) - account.reserved) : '未知'} 次 · 预留 {account.reserved} 次</p>
      {error && <p className="db-task-error" role="alert">{error}</p>}{message && <p className="db-success-message" role="status">{message}</p>}
      <Group><Button className="db-primary-action" variant="filled" size="compact-sm" type="submit" disabled={!connected || busy || !dirty} loading={saving}>保存额度</Button></Group>
    </Stack>
  </form>
}
