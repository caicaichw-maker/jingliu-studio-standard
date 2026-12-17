import React from 'react'
import { AsyncDialogLoading } from './AsyncLoadingFeedback'
import { Tooltip, UnstyledButton } from '@mantine/core'
import { IconHistory, IconPalette, IconPlus, IconBooks, IconListDetails, IconFolders } from '@tabler/icons-react'

import { useUIStore } from './uiStore'
import { useRFStore } from '../canvas/store'
import type { CapabilityBayLaunchScope } from './capabilities/CapabilityBayDialog'
import { $ } from '../canvas/i18n'
import './floatingNavLeft.css'
import { useAuth } from '../auth/store'
import { useTaskInbox } from './useTaskInbox'

const CapabilityBayDialog = React.lazy(async () => {
  const module = await import('./capabilities/CapabilityBayDialog')
  return { default: module.CapabilityBayDialog }
})

type FloatingNavItemProps = {
  label: string
  icon: React.ReactNode
  onClick: (anchorX: number) => void
  unreadCount?: number
  tooltipLabel?: string
  active?: boolean
  primary?: boolean
}

function FloatingNavItem({
  label,
  icon,
  onClick,
  unreadCount = 0,
  tooltipLabel = label,
  active = false,
  primary = false,
}: FloatingNavItemProps): JSX.Element {
  return (
    <Tooltip label={tooltipLabel} position="right" withArrow events={{ hover: true, focus: true, touch: false }}>
      <UnstyledButton
        className="floating-nav-item"
        aria-label={label}
        aria-pressed={active}
        data-primary={primary ? 'true' : undefined}
        data-tour={primary ? 'add-button' : undefined}
        onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          onClick(bounds.left + bounds.width / 2)
        }}
      >
        {icon}
        {unreadCount > 0 && <span className="floating-nav-menu-badge" aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </UnstyledButton>
    </Tooltip>
  )
}

export default function FloatingNav({ className }: { className?: string }): JSX.Element {
  const [capabilityBayOpened, setCapabilityBayOpened] = React.useState(false)
  const capabilityBayOpenRequest = useUIStore((state) => state.capabilityBayOpenRequest)
  const clearCapabilityBayOpenRequest = useUIStore((state) => state.clearCapabilityBayOpenRequest)
  const activePanel = useUIStore((state) => state.activePanel)
  const assetManagerOpen = useUIStore((state) => state.assetManagerOpen)
  const assetManagerTab = useUIStore((state) => state.assetManagerTab)
  const viewOnly = useUIStore((state) => state.viewOnly)
  const setActivePanel = useUIStore((state) => state.setActivePanel)
  const setPanelAnchorX = useUIStore((state) => state.setPanelAnchorX)
  const userId = useAuth((state) => state.user?.sub == null ? null : String(state.user.sub))
  const currentProjectId = useUIStore((state) => state.currentProject?.id ?? '')
  const currentFlow = useUIStore((state) => state.currentFlow)
  const currentChapter = useUIStore((state) => state.currentChapter)
  const canvasProvenanceKey = useRFStore((state) => state.graphProvenanceKey)
  const launchScope = React.useMemo<CapabilityBayLaunchScope | null>(() => {
    if (!capabilityBayOpened) return null
    const selectedGroupIds = useRFStore.getState().nodes.flatMap((node) => (
      node.type === 'groupNode' && node.selected ? [node.id] : []
    ))
    if (currentChapter) {
      if (!currentChapter.projectId || !currentChapter.chapterId || (currentProjectId && currentChapter.projectId !== currentProjectId)) return null
      return {
        projectId: currentChapter.projectId,
        chapterId: currentChapter.chapterId,
        selectedGroupIds: canvasProvenanceKey === `chapter:${currentChapter.chapterId}` ? selectedGroupIds : [],
      }
    }
    if (
      !currentProjectId
      || currentFlow.source !== 'server'
      || currentFlow.ownerType !== 'project'
      || currentFlow.ownerId !== currentProjectId
      || !currentFlow.id
    ) return null
    return {
      projectId: currentProjectId,
      canvasFlowId: currentFlow.id,
      selectedGroupIds: canvasProvenanceKey === `flow:${currentFlow.id}` ? selectedGroupIds : [],
    }
  }, [capabilityBayOpened, canvasProvenanceKey, currentChapter, currentFlow, currentProjectId])
  const taskInbox = useTaskInbox(userId, Boolean(userId))
  const recordsOpen = activePanel === 'generation-history' || activePanel === 'task-inbox'

  React.useEffect(() => {
    if (!capabilityBayOpenRequest) return
    setCapabilityBayOpened(true)
  }, [capabilityBayOpenRequest])

  const closeCapabilityBay = React.useCallback(() => {
    setCapabilityBayOpened(false)
    clearCapabilityBayOpenRequest()
  }, [clearCapabilityBayOpenRequest])

  const navClassName = ['floating-nav', 'floating-nav--left', className].filter(Boolean).join(' ')

  return (
    <div className={navClassName} data-ux-floating data-tour="floating-nav">
      <div className="floating-nav-card" data-ux-floating>
        <nav className="floating-nav-stack" aria-label="画布工具">
          <FloatingNavItem
            label={$('添加节点')}
            icon={<IconPlus size={20} stroke={2} />}
            primary
            active={activePanel === 'add'}
            onClick={(anchorX) => {
              setPanelAnchorX(anchorX)
              setActivePanel(activePanel === 'add' ? null : 'add')
            }}
          />
          <div className="floating-nav-divider" />
          {!viewOnly && ([
            { tab: 'catalog', label: '制作续集', Icon: IconBooks },
            { tab: 'canvas', label: '画布元素', Icon: IconListDetails },
            { tab: 'assets', label: '项目资产', Icon: IconFolders },
          ] as const).map(({ tab, label, Icon }) => (
            <FloatingNavItem
              key={tab}
              label={label}
              icon={<Icon size={18} stroke={1.7} />}
              active={assetManagerOpen && assetManagerTab === tab}
              onClick={() => {
                const state = useUIStore.getState()
                if (state.assetManagerOpen && state.assetManagerTab === tab) state.closeAssetManager()
                else state.openAssetManager(tab)
              }}
            />
          ))}
          <FloatingNavItem
            label="风格库"
            icon={<IconPalette size={18} stroke={1.7} />}
            onClick={(anchorX) => {
              setPanelAnchorX(anchorX)
              setActivePanel(activePanel === 'style-library' ? null : 'style-library')
            }}
            active={activePanel === 'style-library'}
          />
          <div className="floating-nav-divider" />
          <FloatingNavItem
            label="记录"
            icon={<IconHistory size={18} stroke={1.7} />}
            tooltipLabel="生成历史与创作动态"
            active={recordsOpen}
            unreadCount={taskInbox.unreadCount}
            onClick={(anchorX) => {
              setPanelAnchorX(anchorX)
              setActivePanel(recordsOpen ? null : useUIStore.getState().recordsTab)
            }}
          />
        </nav>
      </div>
      {capabilityBayOpened ? (
        <React.Suspense fallback={<AsyncDialogLoading onClose={closeCapabilityBay} />}>
          <CapabilityBayDialog
            opened
            projectId={currentProjectId}
            launchScope={launchScope}
            focusRequest={capabilityBayOpenRequest}
            onClose={closeCapabilityBay}
          />
        </React.Suspense>
      ) : null}
    </div>
  )
}
