import { create } from 'zustand'

import { focusDetachedWorkbench, useDetachedWorkbench } from './detachedWorkbench'
import { resetGenerationView } from './doubao/generationView'

export type CanvasWorkspaceView = 'canvas' | 'workbench'

export const useWorkbenchViewStore = create<{
  view: CanvasWorkspaceView
  setView: (view: CanvasWorkspaceView) => void
}>((set) => ({
  view: 'canvas',
  setView: (view) => {
    if (view === 'canvas') resetGenerationView()
    const child = useDetachedWorkbench.getState().current?.popup
    if (view === 'workbench' && child && !child.closed) focusDetachedWorkbench(child)
    else set({ view })
  },
}))
