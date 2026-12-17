import React from 'react'
import { Popover } from '@mantine/core'
import { IconUser } from '@tabler/icons-react'
import './LicenseAvatar.css'

import type { DesktopLicense } from '../../ui/desktop-media/desktopMediaApi'

export function LicenseAvatar({ displayDocument }: { displayDocument?: Document } = {}): JSX.Element {
  const [license, setLicense] = React.useState<DesktopLicense | null>(null)
  const [status, setStatus] = React.useState('等待获取授权信息')
  const [opened, setOpened] = React.useState(false)
  React.useEffect(() => {
    let active = true
    const read = window.mingDesktop?.info
    if (!read) {
      setStatus('当前环境未提供桌面授权信息')
      return
    }
    read().then(({ license: value }) => {
      if (!active) return
      if (value?.usage === 'perpetual') setLicense(value)
      else setStatus(value === null ? '当前环境无客户授权记录' : '当前版本未提供授权信息')
    }).catch(() => { if (active) setStatus('授权信息读取失败') })
    return () => { active = false }
  }, [])

  return <Popover opened={opened} onChange={setOpened} position="bottom-end" offset={8} withinPortal portalProps={displayDocument ? { target: displayDocument.body } : undefined}>
    <Popover.Target>
      <button type="button" className="license-avatar" aria-label={license ? '用户授权，永久' : '用户授权'}
        aria-expanded={opened} onClick={() => setOpened(value => !value)}>
        <span className="license-avatar__portrait"><IconUser aria-hidden="true" size={20} stroke={1.7}/></span>
        {license && <span className="license-avatar__badge">永久</span>}
      </button>
    </Popover.Target>
    <Popover.Dropdown className="license-avatar-panel">
      <strong>用户授权</strong>
      {license ? <dl>
        <div><dt>授权期限</dt><dd>永久有效</dd></div>
        <div><dt>签发日期</dt><dd>{new Date(license.issuedAt).toLocaleDateString('zh-CN')}</dd></div>
      </dl> : <p>{status}</p>}
    </Popover.Dropdown>
  </Popover>
}
