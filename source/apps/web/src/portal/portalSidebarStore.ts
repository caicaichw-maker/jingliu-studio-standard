import { create } from 'zustand'

export type PortalSidebarPage = 'home' | 'projects' | 'styles' | 'prompts' | 'novels'

/** Page remounts share one layout preference rather than resetting their own state. */
export const usePortalSidebarStore = create<{
  collapsed: boolean
  toggle: () => void
}>(set => ({
  collapsed: false,
  toggle: () => set(state => ({ collapsed: !state.collapsed })),
}))
