import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { IconCheck, IconCopy, IconExternalLink, IconFolderOpen } from '@tabler/icons-react'
import type { JianyingReceipt } from '../../../ui/desktop-media/desktopMediaApi'

export function WorkbenchDialog({ label, close, children, returnFocus }: { label: string; close: () => void; children: ReactNode; returnFocus?: () => HTMLElement | null }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = ref.current
    const previous = element?.ownerDocument.activeElement
    if (typeof element?.showModal === 'function') element.showModal()
    else element?.setAttribute('open', '')
    return () => {
      if (typeof element?.close === 'function') element.close()
      const target = returnFocus?.() ?? previous
      if (target && 'focus' in target && target.isConnected) (target as HTMLElement).focus()
    }
  }, [])
  return <dialog ref={ref} className="dw-dialog dw-modal" aria-label={label} aria-modal="true"
    onCancel={event => { event.preventDefault(); close() }}>{children}</dialog>
}

export function JianyingExportResult({ receipt, omitted, close, returnFocus }: { receipt: JianyingReceipt; omitted: string[]; close: () => void; returnFocus: () => HTMLElement | null }) {
  const [launching, setLaunching] = useState(false)
  const [launch, setLaunch] = useState('')
  const [choose, setChoose] = useState(false)
  const [copied, setCopied] = useState('')
  async function open(pick = false) {
    const command = window.mingDesktop?.launchJianying
    if (!command) { setLaunch('请在新版桌面客户端打开剪映。'); return }
    setLaunching(true)
    try {
      const result = await command(pick)
      if (result.status === 'started') setLaunch('已请求启动剪映。')
      else if (result.status !== 'canceled') setLaunch(result.message ?? '无法启动剪映，请重试。')
      setChoose(result.status !== 'started')
    } catch {
      setLaunch('桌面启动请求失败，请返回 miimTV 主窗口后重试。')
      setChoose(true)
    } finally { setLaunching(false) }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(receipt.path); setCopied('已复制路径') }
    catch { setCopied('复制失败，可选中上方路径手动复制。') }
  }
  const folder = receipt.path.split(/[\\/]/).filter(Boolean).at(-1) || receipt.name
  return <WorkbenchDialog label="剪映草稿导出结果" close={close} returnFocus={returnFocus}>
    <h2><IconCheck size={18}/> 剪映草稿已导出</h2>
    <p>{receipt.clips} 段视频 · {receipt.duration.toFixed(2)} 秒</p>
    <p>本地草稿名称 <strong>{folder}</strong></p>
    <p className="dw-export-path">{receipt.path}</p>
    <p>打开剪映后，在「本地草稿」中选择这份草稿。</p>
    {omitted.length > 0 && <><p>已省略以下片段</p><ul>{omitted.map(item => <li key={item}>{item}</li>)}</ul></>}
    {(launch || copied) && <p role="status">{launch}{launch && copied && '　'}{copied}</p>}
    <footer>
      <button type="button" autoFocus onClick={close}>关闭</button>
      {window.mingDesktop?.openFolder && <button type="button" onClick={() => void window.mingDesktop?.openFolder(receipt.path).catch(e => setLaunch(String(e)))}><IconFolderOpen size={16}/>打开目录</button>}
      <button type="button" onClick={() => void copy()}><IconCopy size={16}/>复制路径</button>
      {choose && <button type="button" disabled={launching} onClick={() => void open(true)}>选择安装程序</button>}
      <button className="dw-primary" type="button" disabled={launching} onClick={() => void open()}><IconExternalLink size={16}/>{launching ? '正在打开…' : '打开剪映'}</button>
    </footer>
  </WorkbenchDialog>
}
