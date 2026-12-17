import { streamSSE } from 'hono/streaming'
import type { AppContext } from '../../types'
import type { ProDraft } from '../../../../../packages/schemas/novel-pro'
import { activeProDraft, subscribeProDraft } from './pro-events'
import { checkedProDraft } from './pro.service'

export async function streamProDraft(c: AppContext, owner: string, id: string) {
  await checkedProDraft(c, owner, id)
  return streamSSE(c, async stream => {
    let closed = false, queue = Promise.resolve(), finish: () => void = () => {}
    const done = new Promise<void>(resolve => { finish = () => { closed = true; resolve() } })
    const send = (draft: ProDraft) => {
      queue = queue.then(async () => {
        if (closed) return
        await stream.writeSSE({ event: 'draft', data: JSON.stringify({ draft }) })
        if (draft.status !== 'running') finish()
      }).catch(finish)
    }
    const unsubscribe = subscribeProDraft(id, send)
    stream.onAbort(finish)
    const heartbeat = setInterval(() => {
      if (!closed) queue = queue.then(async () => { await stream.writeSSE({ event: 'ping', data: '{}' }) }).catch(finish)
    }, 15000)
    try { send(structuredClone(activeProDraft(owner, id) ?? await checkedProDraft(c, owner, id))); await done; await queue }
    finally { clearInterval(heartbeat); unsubscribe() }
  })
}
