import React from 'react'
import { Modal } from '@mantine/core'
import { MantineRuntimeProvider } from '../runtime/MantineRuntimeProvider'
import { LocalWorkspaceNotice } from './LocalWorkspaceNotice'
import { useAuth } from './store'

export interface LoginModalProps {
  opened: boolean
  onClose: () => void
}

export function LoginModal({ opened, onClose }: LoginModalProps): JSX.Element {
  const connected = useAuth(state => Boolean(state.token))
  React.useEffect(() => { if (opened && connected) onClose() }, [opened, connected, onClose])
  return <MantineRuntimeProvider><Modal opened={opened && !connected} onClose={onClose} title="本机工作区" centered><LocalWorkspaceNotice /></Modal></MantineRuntimeProvider>
}
