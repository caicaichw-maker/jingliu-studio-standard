import React from 'react'
import { Drawer, Loader } from '@mantine/core'

const AgentStateStoragePanel = React.lazy(() => import('./AgentStateStoragePanel'))

export function AgentStateStorageDrawer({ opened, onClose }: { opened: boolean; onClose: () => void }): JSX.Element {
  return (
    <Drawer className="app-state-storage-drawer" opened={opened} onClose={onClose} title="高级调试 · 状态存储" position="right" size="min(760px, 94vw)" padding="md">
      {opened ? <React.Suspense fallback={<Loader size="sm" aria-label="加载状态存储" />}>
        <AgentStateStoragePanel className="app-state-storage-panel" opened={opened} />
      </React.Suspense> : null}
    </Drawer>
  )
}
