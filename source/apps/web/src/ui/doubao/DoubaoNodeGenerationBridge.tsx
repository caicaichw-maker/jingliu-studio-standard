import { useEffect, useRef } from 'react'
import { DOUBAO_GENERATE_NODE_EVENT, DOUBAO_CANCEL_NODE_EVENT } from './doubaoVideoModel'
import { generateDoubaoVideoNode } from './generateDoubaoVideoNode'
import { cancelDoubaoVideoNode } from './cancelDoubaoVideoNode'
import { toast } from '../toast'

export function DoubaoNodeGenerationBridge({ save }: { save: () => Promise<boolean> }): null {
  const latestSave = useRef(save)
  latestSave.current = save
  useEffect(() => {
    const generate = (event: Event): void => {
      if (!(event instanceof CustomEvent) || typeof event.detail !== 'string') return
      void generateDoubaoVideoNode(event.detail, () => latestSave.current())
        .then(() => toast('任务已提交，可在镜流查看进度', 'info'))
        .catch((error: unknown) => toast(error instanceof Error ? error.message : String(error), 'error'))
    }
    window.addEventListener(DOUBAO_GENERATE_NODE_EVENT, generate)
    const cancel = (event: Event): void => {
      if (!(event instanceof CustomEvent) || typeof event.detail !== 'string') return
      void cancelDoubaoVideoNode(event.detail)
        .then(message => toast(message, 'info'))
        .catch((error: unknown) => toast(error instanceof Error ? error.message : String(error), 'error'))
    }
    window.addEventListener(DOUBAO_CANCEL_NODE_EVENT, cancel)
    return () => {
      window.removeEventListener(DOUBAO_GENERATE_NODE_EVENT, generate)
      window.removeEventListener(DOUBAO_CANCEL_NODE_EVENT, cancel)
    }
  }, [])
  return null
}
