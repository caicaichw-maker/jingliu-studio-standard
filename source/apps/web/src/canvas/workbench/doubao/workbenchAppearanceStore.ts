import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type WorkbenchAppearance = 'dark' | 'charcoal' | 'light'
export const useWorkbenchAppearanceStore = create<{ appearance: WorkbenchAppearance }>()(
  persist(() => ({ appearance: 'charcoal' as WorkbenchAppearance }), {
    name: 'ming-workbench-appearance-v1',
    partialize: ({ appearance }) => ({ appearance }),
    merge: (saved, current) => {
      const value = saved && typeof saved === 'object' && 'appearance' in saved ? saved.appearance : undefined
      return {
        ...current,
        appearance: value === 'light' || value === 'dark' || value === 'charcoal' ? value : current.appearance,
      }
    },
  }),
)
