// A blank draft is scoped to its real canvas. It does not delete durable history.
const PREFIX='mingstudio.aiChat.freshDraft.v1:'
export function readFreshChatDraft(scope:string):string|null {
 if(!scope||typeof window==='undefined')return null
 return window.localStorage.getItem(PREFIX+scope)
}
export function beginFreshChatDraft(scope:string):string|null {
 if(!scope)return null
 const epoch=crypto.randomUUID();window.localStorage.setItem(PREFIX+scope,epoch);return epoch
}
/** A late acceptance for an older draft must never unlock a newer blank draft. */
export function acceptFreshChatDraft(scope:string,epoch:string|null):boolean {
 if(!scope||!epoch||readFreshChatDraft(scope)!==epoch)return false
 window.localStorage.removeItem(PREFIX+scope);return true
}
