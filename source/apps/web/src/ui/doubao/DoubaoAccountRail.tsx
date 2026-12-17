import React from 'react'
import { Tooltip } from '@mantine/core'
import { IconUsers, IconChevronLeft, IconVideo, IconLayoutBoard } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { openDoubaoCanvasWorkbench } from './openDoubaoCanvasWorkbench'
import { useDoubao, doubaoState } from './useDoubao'
import { accountActivity, accountLabel, accountTone } from './doubaoPresentation'
import { DOUBAO_AUTO_ACCOUNT, effectiveDoubaoAccountSelection } from './doubaoAccountSelection'
import { doubaoTheme } from './doubaoTheme'
import { useWorkbenchViewStore } from '../../canvas/workbench/workbenchViewStore'
import './doubao.css'

/** 画布内选择账号 / 自动分配，账号与任务管理打开内置浏览器。 */
export function DoubaoAccountRail({ projectId, flowId, onOpenBrowser }: {
  projectId: string; flowId: string; onOpenBrowser: () => void
}): JSX.Element {
  const { status, connected, busy, selectedByProject, collapsed } = useDoubao()
  const workspaceView = useWorkbenchViewStore(state => state.view)
  const selection = effectiveDoubaoAccountSelection(selectedByProject[projectId])
  const selected = status?.accounts.find(account => account.id === selection)
  const activity = accountActivity(status?.transfers || [], projectId)
  React.useEffect(() => { void flowId }, [projectId, flowId])
  return <div className="ming-doubao db-rail-host" data-workspace-view={workspaceView} style={doubaoTheme} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
    <aside className={`db-rail${collapsed ? ' is-collapsed' : ''}`} aria-label="豆包账号栏">
      {collapsed ? <Tooltip label="展开豆包账号栏" position="right"><button type="button" className="db-icon-button" aria-label="展开豆包账号栏" onClick={() => doubaoState.collapse(false)}><IconUsers size={20} /><i className={`db-dot ${connected ? 'normal' : 'unknown'}`} /></button></Tooltip> : <>
        <Tooltip label="收起账号栏" position="right"><button type="button" className="db-icon-button db-collapse" aria-label="收起豆包账号栏" onClick={() => doubaoState.collapse(true)}><IconChevronLeft size={16} /></button></Tooltip>
        <div className="db-rail-accounts">
          {status?.accounts.map((account, index) => <Tooltip key={account.id} position="right" multiline w={252} label={<><strong>{account.nickname || account.name}</strong><div>{accountLabel(account, connected)}</div><div>本项目处理中：{connected ? activity.get(account.id) || 0 : '未知'}</div><div>今日额度：{connected ? `${account.usedToday}/${account.dailyLimit}，预留 ${account.reserved}` : '未知'}</div></>}>
            <button type="button" className="db-icon-button db-avatar" aria-label={`选择豆包账号：${account.name}，${accountLabel(account, connected)}`} aria-pressed={selected?.id === account.id} data-working={connected && activity.has(account.id)} onClick={() => { if (connected && account.enabled && !busy) doubaoState.select(projectId, account.id) }}>
              <span>{Array.from(account.nickname || account.name)[0] || index + 1}</span><i className={`db-dot ${accountTone(account, connected)}`} />
              {connected && activity.has(account.id) && <b className="db-working-count">{activity.get(account.id)}</b>}
            </button>
          </Tooltip>)}
          {connected && status?.accounts.length === 0 && <Tooltip label="打开豆包浏览器添加账号" position="right"><button type="button" className="db-icon-button" aria-label="打开豆包浏览器添加账号" onClick={onOpenBrowser} disabled={busy}><IconUsers size={20} /><i className="db-dot unknown" /></button></Tooltip>}
          {!connected && <Tooltip label="豆包桌面通道离线" position="right"><button type="button" className="db-icon-button" aria-label="豆包桌面通道离线" onClick={onOpenBrowser} disabled={busy}><IconUsers size={20} /><i className="db-dot unknown" /></button></Tooltip>}
        </div>
        <div className="db-rail-bottom">
          <Tooltip label="进入视频工作台" position="right"><button type="button" className="db-icon-button" aria-label="进入视频工作台" disabled={busy} onClick={() => {
            void openDoubaoCanvasWorkbench(projectId, flowId).catch((error: unknown) => {
              notifications.show({ title: '画布工作台未能打开', message: error instanceof Error ? error.message : String(error), color: 'red' })
            })
          }}><IconLayoutBoard size={19} /></button></Tooltip>
          <Tooltip label="自动分配可用账号" position="right"><button type="button" className="db-icon-button" aria-label="自动分配可用账号" aria-pressed={selection === DOUBAO_AUTO_ACCOUNT} disabled={!projectId || busy} onClick={() => doubaoState.select(projectId, DOUBAO_AUTO_ACCOUNT)}><IconUsers size={20} /><i className={`db-dot ${connected ? 'normal' : 'unknown'}`} /></button></Tooltip>
          <Tooltip label="打开豆包浏览器" position="right"><button type="button" className="db-icon-button" aria-label="打开豆包浏览器" onClick={onOpenBrowser} disabled={busy}><IconVideo size={19} /></button></Tooltip>
        </div>
      </>}
    </aside>
  </div>
}
