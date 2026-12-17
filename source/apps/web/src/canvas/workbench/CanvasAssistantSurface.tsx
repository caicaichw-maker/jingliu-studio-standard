import React from 'react'
import { useWorkbenchViewStore } from './workbenchViewStore'
import './canvasAssistantSurface.css'

/** Keep conversation drafts and in-flight work mounted while removing its workbench UI. */
export function CanvasAssistantSurface({ children }: React.PropsWithChildren): JSX.Element {
  const hidden = useWorkbenchViewStore(state => state.view === 'workbench')
  return <div className="tc-canvas-assistant-surface" hidden={hidden} aria-hidden={hidden} {...(hidden ? { inert: '' } : {})}>{children}</div>
}
