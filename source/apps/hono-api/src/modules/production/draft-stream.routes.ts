import {streamSSE} from 'hono/streaming'
import type {AppContext} from '../../types'
import {checkedDraft} from './drafts.service'
import {activeProductionDraft,subscribeProductionDraft} from './draft-events'
import type {ProductionDraft} from '../../../../../packages/schemas/production-draft'

export async function streamProductionDraft(c:AppContext,owner:string,id:string){
 const initial=await checkedDraft(c,owner,id)
 return streamSSE(c,async stream=>{
  let finish:()=>void=()=>{},queue=Promise.resolve(),closed=false
  const done=new Promise<void>(resolve=>{finish=()=>{closed=true;resolve()}})
  const send=(draft:ProductionDraft)=>{queue=queue.then(async()=>{if(closed)return;await stream.writeSSE({event:'draft',data:JSON.stringify({draft})});if(!['script_running','json_running'].includes(draft.status))finish()}).catch(()=>finish())}
  const unsubscribe=subscribeProductionDraft(id,send)
  stream.onAbort(finish)
  const heartbeat=setInterval(()=>{if(!closed)queue=queue.then(async()=>{await stream.writeSSE({event:'ping',data:'{}'})}).catch(()=>finish())},15000)
  try{send(activeProductionDraft(owner,id)??initial);await done;await queue}finally{clearInterval(heartbeat);unsubscribe()}
 })
}
