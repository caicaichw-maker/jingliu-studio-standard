import React from 'react'
import type {Node} from '@xyflow/react'
import {DoubaoPromptSection} from '../nodes/taskNode/components/DoubaoPromptSection'
import {extractNodePrimaryAssetReference} from '../nodes/taskNode/upstreamReferences'
import {useRFStore} from '../store'
import {useUIStore} from '../../ui/uiStore'
import type {MentionSuggestionItem} from '../nodes/taskNode/components/PromptSection'

export function ProductionDoubaoPrompt({node,nodes,readOnly}:{node:Node;nodes:Node[];readOnly:boolean}):JSX.Element{
 const [mentionOpen,setMentionOpen]=React.useState(false)
 const [,setMentionFilter]=React.useState('')
 const meta=React.useRef<{at:number;caret:number}|null>(null)
 const items:MentionSuggestionItem[]=nodes.flatMap(source=>{
  if(source.id===node.id)return []
  const image=extractNodePrimaryAssetReference(source)
  return image?[{username:image.assetRefId,display_name:image.displayName,profile_picture_url:image.url,nodeId:source.id,source:'asset' as const,isConnected:true,assetBinding:{url:image.url,assetId:image.assetId,assetRefId:image.assetRefId,assetName:image.displayName,role:'reference' as const}}]:[]
 })
 const patch=(value:Record<string,unknown>)=>{if(!readOnly)useRFStore.getState().updateNodeData(node.id,value)}
 const apply=(item:MentionSuggestionItem)=>{
  const binding=item.assetBinding;if(readOnly||!binding?.url)return
  const data=useRFStore.getState().nodes.find(source=>source.id===node.id)?.data??{}
  const inputs:Array<unknown>=Array.isArray(data.assetInputs)?data.assetInputs:[]
  const existing=inputs.some(input=>input&&typeof input==='object'&&'url'in input&&input.url===binding.url)
  if(!existing)patch({assetInputs:[...inputs,{url:binding.url,assetId:binding.assetId,assetRefId:binding.assetRefId,name:binding.assetName,role:'reference'}],referenceImageMode:'optional'})
 }
 return <DoubaoPromptSection nodeId={node.id} layout="media-focus" hideBrainButton readOnly={readOnly} prompt={typeof node.data.prompt==='string'?node.data.prompt:''} setPrompt={()=>{}} onUpdateNodeData={patch} mentionOpen={mentionOpen} setMentionOpen={setMentionOpen} setMentionFilter={setMentionFilter} mentionItems={items} mentionMetaRef={meta} onMentionApplied={apply} isDarkUi nodeShellText="#eef0f4" projectId={useUIStore.getState().currentProject?.id??''}/>
}
