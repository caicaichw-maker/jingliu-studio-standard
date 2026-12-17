import React from 'react'
import { Button } from '@mantine/core'
import { useDoubao, doubaoState } from './useDoubao'

export function DoubaoStatusNotice(): JSX.Element | null {
  const { error, actionError, loading, connected } = useDoubao()
  if (!error && !actionError && connected) return null
  return <div className="db-notice" role={error || actionError ? 'alert' : 'status'}>
    <strong>{error ? '豆包桌面通道离线' : actionError ? '操作未完成' : '正在连接豆包桌面通道'}</strong>
    {error && <p>{error}</p>}
    {actionError && <p>{actionError}</p>}
    {error && <p>请通过「启动miimTV」启动桌面通道，然后重新连接。</p>}
    {error && <Button variant="default" size="compact-xs" loading={loading} onClick={() => { void doubaoState.refresh() }}>重新连接</Button>}
    {actionError && <Button variant="subtle" size="compact-xs" onClick={() => doubaoState.clearActionError()}>收起操作提示</Button>}
  </div>
}
