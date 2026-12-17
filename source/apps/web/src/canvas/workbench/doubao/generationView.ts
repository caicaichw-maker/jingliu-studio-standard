import { create } from 'zustand'
import type { DoubaoTransfer } from '../../../ui/doubao/doubaoApi'

type Receipt = Pick<DoubaoTransfer, 'id' | 'target' | 'phase' | 'mode' | 'platformGenerating' | 'chatConfirmationObservedAt'>
export const useGenerationView = create<{ticket:number; receipts:Receipt[]}>(() => ({ticket:0,receipts:[]}))

// One explicit press may enqueue several shots. Only that press can request
// a view, and manual navigation invalidates all its later acknowledgements.
export function resetGenerationView() {
  const ticket = useGenerationView.getState().ticket + 1
  useGenerationView.setState({ticket,receipts:[]})
  return ticket
}

export function followAcceptedGeneration(ticket:number, receipt:Receipt) {
  if (window.ensureJingliuBackground || window.independentJingliu || useGenerationView.getState().ticket !== ticket) return false
  useGenerationView.setState(state => ({receipts:[...state.receipts,receipt]}))
  return true
}

export function executingReceipt(receipts:Receipt[], tasks:Receipt[], projectId:string, episodeId:string) {
  for (const receipt of receipts) {
    if (receipt.target.projectId !== projectId || receipt.target.episodeId !== episodeId) continue
    const task = tasks.find(row => row.id === receipt.id) ?? receipt
    if (['preparing','filled','dispatching'].includes(task.phase)) return task.id
    if (task.phase==='submitted' && task.mode==='chat' && !task.chatConfirmationObservedAt && !task.platformGenerating) return task.id
  }
  return null
}
