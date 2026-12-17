import React from 'react'
import { useTaskInbox } from './useTaskInbox'
import { useAuth } from '../auth/store'
import { useUIStore } from './uiStore'

/** 「记录」面板的统一 tab：生成历史 / 创作动态。 */
export function RecordsTabs(): JSX.Element {
  const activePanel = useUIStore((state) => state.activePanel)
  const setActivePanel = useUIStore((state) => state.setActivePanel)
  const setRecordsTab = useUIStore((state) => state.setRecordsTab)
  const userId = useAuth((state) => state.user?.sub == null ? null : String(state.user.sub))
  const inbox = useTaskInbox(userId, activePanel === 'task-inbox' || activePanel === 'generation-history')
  const unread = inbox.unreadCount
  const go = (tab: 'generation-history' | 'task-inbox') => {
    setRecordsTab(tab)
    setActivePanel(tab)
  }
  return (
    <div className="records-tabs" role="tablist" aria-label="记录">
      <button
        type="button"
        role="tab"
        className="records-tabs__tab"
        aria-selected={activePanel === 'generation-history'}
        data-active={activePanel === 'generation-history' ? 'true' : 'false'}
        onClick={() => go('generation-history')}
      >
        生成历史
      </button>
      <button
        type="button"
        role="tab"
        className="records-tabs__tab"
        aria-selected={activePanel === 'task-inbox'}
        data-active={activePanel === 'task-inbox' ? 'true' : 'false'}
        onClick={() => go('task-inbox')}
      >
        创作动态
        {unread > 0 ? <span className="records-tabs__badge">{unread > 99 ? '99+' : unread}</span> : null}
      </button>
    </div>
  )
}
