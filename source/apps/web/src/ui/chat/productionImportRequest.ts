import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CreativeGuide, CreativeGuideScope } from '../creative-guide/creativeGuideClient'
import { useUIStore } from '../uiStore'

export type ProductionImportRequest = { id: string; replica: boolean; pro?: boolean; scope: CreativeGuideScope; guide?: CreativeGuide; sourceNodeId?: string; automaticNovel?: boolean }
export const useProductionImportRequest = create<{ request: ProductionImportRequest | null; clear: () => void }>()(persist(set => ({ request: null, clear: () => set({ request: null }) }), { name: 'mingstudio-production-panel', partialize: state => ({ request: state.request ? { id:state.request.id, replica:state.request.replica, pro:state.request.pro, scope:state.request.scope, sourceNodeId:state.request.sourceNodeId } : null }) }))
export function openProductionImport(input: Omit<ProductionImportRequest, 'id'>): void {
  useUIStore.getState().setAiChatOpen(true)
  useProductionImportRequest.setState({ request: { ...input, id: crypto.randomUUID() } })
}
