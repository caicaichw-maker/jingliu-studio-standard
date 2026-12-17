import React from 'react'
import { Button, NumberInput, TextInput } from '@mantine/core'
import type { DoubaoAccount } from './doubaoApi'
import { doubaoState, useDoubao } from './useDoubao'

export function DoubaoAccountForm({ onCreated, autoFocus = false }: {
  onCreated: (account: DoubaoAccount) => void; autoFocus?: boolean
}): JSX.Element {
  const { connected, busy } = useDoubao()
  const [name, setName] = React.useState('')
  const [limit, setLimit] = React.useState<string | number>(2)
  const [error, setError] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const pending = React.useRef(false)
  const input = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => { if (autoFocus) input.current?.focus() }, [autoFocus])
  return <form className="db-add-account" noValidate onSubmit={event => {
    event.preventDefault()
    if (pending.current) return
    if (!name.trim()) { setError('请填写账号备注，方便区分不同登录窗口。'); input.current?.focus(); return }
    if (limit === '' || !Number.isInteger(Number(limit)) || Number(limit) < 0 || Number(limit) > 1000) { setError('每日本机提交上限需要是 0–1000 的整数。'); return }
    pending.current = true; setSubmitting(true); setError('')
    const existing = new Set(doubaoState.store.getState().status?.accounts.map(account => account.id))
    void (async () => {
      try {
        await doubaoState.operate('accounts', { name: name.trim(), dailyLimit: Number(limit) })
        const created = doubaoState.store.getState().status?.accounts.find(account => !existing.has(account.id) && account.name === name.trim())
        if (!created) throw new Error('账号列表未返回新账号，请刷新列表核对，避免重复添加。')
        onCreated(created)
      } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : String(failure)) }
      finally { pending.current = false; setSubmitting(false) }
    })()
  }}>
    <h3 className="db-section-heading">添加账号</h3>
    <p className="db-secondary">创建独立的豆包登录窗口。添加后，请打开浏览器完成登录。</p>
    <TextInput className="db-account-name" ref={input} label="账号备注" placeholder="例如：我的豆包" maxLength={80} value={name} disabled={busy} onChange={event => setName(event.currentTarget.value)} />
    <NumberInput className="db-account-limit" label="每日本机提交上限" description="仅限制本机自动提交次数，不代表平台余额" min={0} max={1000} allowDecimal={false} value={limit} disabled={busy} onChange={setLimit} />
    {error && <p className="db-task-error" role="alert">{error}</p>}
    {!connected && <p className="db-secondary">豆包桌面通道未连接，连接后可添加账号。</p>}
    <Button className="db-add-submit" type="submit" loading={submitting} disabled={!connected || busy}>添加账号</Button>
  </form>
}
