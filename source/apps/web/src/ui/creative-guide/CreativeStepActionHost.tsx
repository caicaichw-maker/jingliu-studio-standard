import React, { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type ActionPlacement = { host: HTMLElement | null }
const ActionHost = createContext<ActionPlacement | null>(null)

/** One controller, one action surface. Workbench controls stay inline; chat
 * controls render in the composer and disappear while a turn is running. */
export function CreativeStepActionProvider({ host, children }: ActionPlacement & { children: ReactNode }): JSX.Element {
  return <ActionHost.Provider value={{ host }}>{children}</ActionHost.Provider>
}

export function CreativeStepActions({ children }: { children: ReactNode }): JSX.Element | null {
  const placement = useContext(ActionHost)
  const actions = <div className="ming-guide-stage-buttons" role="group" aria-label="当前步骤按钮">{children}</div>
  if (!placement) return actions
  return placement.host ? createPortal(actions, placement.host) : null
}
