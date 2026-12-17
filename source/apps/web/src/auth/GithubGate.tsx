import React from 'react'
import { useAuth } from './store'
import { PanelCard } from '../ui/PanelCard'
import { LocalWorkspaceNotice } from './LocalWorkspaceNotice'

export default function LocalWorkspaceGate({ children, className }: { children: React.ReactNode; className?: string }): JSX.Element {
  const connected = useAuth(state => Boolean(state.token))
  const loading = useAuth(state => state.loading)
  const gateClassName = ['github-gate', className].filter(Boolean).join(' ')
  if (loading) return <div className={gateClassName} aria-busy="true" />
  if (connected) return <div className={gateClassName} style={{ height: '100%', width: '100%' }}>{children}</div>
  return <div className={gateClassName} style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><PanelCard className="github-gate-card" padding="comfortable" style={{ width: 'min(460px, calc(100vw - 32px))' }}><LocalWorkspaceNotice /></PanelCard></div>
}