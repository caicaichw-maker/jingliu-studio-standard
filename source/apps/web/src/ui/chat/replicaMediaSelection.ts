import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CreativeGuideScope } from '../creative-guide/creativeGuideClient'
import type { ChatAssetInput } from './chatRequestPayload'

export type ReplicaImageUse = 'character' | 'pet' | 'scene' | 'prop' | 'context'
type Selection = { sourceId: string | null; materials: Record<string, ReplicaImageUse> }
export const replicaScopeKey = (scope: CreativeGuideScope): string => JSON.stringify([scope.projectId, scope.chapterId || scope.flowId])
export const useReplicaMediaSelection = create<{ selections: Record<string, Selection>; patch: (scope: CreativeGuideScope, update: Partial<Selection>) => void }>()(persist(set => ({ selections: {}, patch: (scope, update) => set(state => {
  const key = replicaScopeKey(scope)
  return { selections: { ...state.selections, [key]: { ...(state.selections[key] ?? {sourceId:null,materials:{}}), ...update } } }
}) }), { name: 'mingstudio-replica-media-selection' }))

export function recordReplicaUpload(scope: CreativeGuideScope, item: { kind: 'video' | 'image'; id: string }): void {
  const { selections, patch } = useReplicaMediaSelection.getState()
  if (item.kind === 'video') {
    patch(scope, { sourceId: item.id })
  } else {
    patch(scope, { materials: { ...selections[replicaScopeKey(scope)]?.materials, [item.id]: 'context' } })
  }
}

export function replicaMediaInputs(scope: CreativeGuideScope, nodes: readonly { id: string; data: Record<string, unknown> }[]): ChatAssetInput[] {
  const selection = useReplicaMediaSelection.getState().selections[replicaScopeKey(scope)]
  if (!selection?.sourceId) throw new Error('请在“原片与资料”中选择或上传一条原视频')
  const source = nodes.find(node => node.id === selection.sourceId)
  if (source?.data.kind !== 'video' || typeof source.data.videoUrl !== 'string' || !source.data.videoUrl) throw new Error('原视频已变化，请重新选择')
  const inputs: ChatAssetInput[] = [{ nodeId: source.id, url: source.data.videoUrl, name: String(source.data.label || source.id), mediaType: 'video', role: 'reference' }]
  for (const [id, usage] of Object.entries(selection.materials)) {
    const node = nodes.find(node => node.id === id)
    if (!node || typeof node.data.imageUrl !== 'string' || !node.data.imageUrl) throw new Error('所选资料图已不可用，请移除或重新上传')
    inputs.push({ nodeId: id, url: node.data.imageUrl, name: String(node.data.label || id), mediaType: 'image', role: usage === 'pet' ? 'reference' : usage })
  }
  if (inputs.length > 12) throw new Error('每次最多一条原视频和11张资料图，请减少本批资料')
  return inputs
}
