import type {ProductionDraft} from '../../../../../packages/schemas/production-draft'
const active=new Map<string,ProductionDraft>(),listeners=new Map<string,Set<(draft:ProductionDraft)=>void>>(),timers=new Map<string,ReturnType<typeof setTimeout>>()
export const activeProductionDraft=(owner:string,id:string):ProductionDraft|undefined=>{const draft=active.get(id);return draft?.owner===owner?draft:undefined}
function notify(draft:ProductionDraft){for(const listener of listeners.get(draft.id)??[])listener(structuredClone(draft))}
export function publishProductionDraft(draft:ProductionDraft,final=false):void{
 active.set(draft.id,draft)
 if(final){const timer=timers.get(draft.id);if(timer)clearTimeout(timer);timers.delete(draft.id);notify(draft);active.delete(draft.id);return}
 if(!timers.has(draft.id))timers.set(draft.id,setTimeout(()=>{timers.delete(draft.id);notify(draft)},80))
}
export function subscribeProductionDraft(id:string,listener:(draft:ProductionDraft)=>void):()=>void{
 let group=listeners.get(id);if(!group){group=new Set();listeners.set(id,group)}group.add(listener)
 return()=>{group.delete(listener);if(!group.size)listeners.delete(id)}
}
