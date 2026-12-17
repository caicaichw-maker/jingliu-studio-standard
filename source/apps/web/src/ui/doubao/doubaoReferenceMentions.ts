import type {Node} from '@xyflow/react'
import {extractNodePrimaryAssetReference} from '../../canvas/nodes/taskNode/upstreamReferences'
import {collectPromptMentionAliases} from '../../runner/promptMentionAliases'
import type {DoubaoReferenceMention} from '../../../../../packages/schemas/doubao-submission-text'
export function doubaoReferenceMentions(nodes:Node[],assetInputs:unknown,urls:readonly string[]):DoubaoReferenceMention[]{
 const result:DoubaoReferenceMention[]=[]
 const add=(url:string,input:Parameters<typeof collectPromptMentionAliases>[0])=>{if(urls.includes(url))for(const token of collectPromptMentionAliases(input))result.push({token,url})}
 for(const node of nodes){const meta=extractNodePrimaryAssetReference(node);if(meta)add(meta.url,{nodeId:node.id,assetId:meta.assetId,assetRefId:meta.assetRefId,displayName:meta.displayName})}
 if(Array.isArray(assetInputs))for(const input of assetInputs){if(!input||typeof input!=='object')continue;const value=input as Record<string,unknown>;if(typeof value.url==='string')add(value.url,{assetId:value.assetId,assetRefId:value.assetRefId,name:value.name})}
 for(const url of urls)if(!result.some(item=>item.url===url)){
  let hash=2166136261;for(let i=0;i<url.length;i++)hash=Math.imul(hash^url.charCodeAt(i),16777619)
  result.push({token:`reference-${(hash>>>0).toString(16)}`,url})
 }
 return result
}
