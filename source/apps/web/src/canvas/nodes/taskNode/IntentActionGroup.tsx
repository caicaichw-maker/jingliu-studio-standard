import React from 'react'
import {Group,Tooltip,ActionIcon,Button} from '@mantine/core'
import {IconMessageCircle} from '@tabler/icons-react'
import {INTENT_ACTIONS} from './intentActions'
import {useChatCommandStore} from '../../../ui/chat/chatCommandStore'
import {dispatchCanvasConversation} from '../../../ui/chat/dispatchCanvasConversation'
import {openProductionImport} from '../../../ui/chat/productionImportRequest'
import {useCurrentGuideScope} from '../../../ui/production/useProductionScope'

type Props={nodeId:string;kind:string;semanticKind?:string;nodeData?:Record<string,unknown>;preset?:string;isLastSegment?:boolean;filmOnly?:boolean}
const names:Readonly<Record<string,string>>={generate_scene_references:'准备角色与场景节点',generate_shot_placeholders:'准备分镜设计节点',generate_video_nodes:'准备视频提示词节点'}
/** Node intentions start a scoped creative conversation; they never launch media or a film workflow. */
export function IntentActionGroup(props:Props):JSX.Element|null {
 const busy=useChatCommandStore(s=>s.busy||Boolean(s.pending))
 const scope=useCurrentGuideScope()
 const actions=props.filmOnly?[]:INTENT_ACTIONS.filter(a=>a.applicableTo(props))
 if(!actions.length&&props.kind!=='text')return null
 const discuss=(goal:string)=>dispatchCanvasConversation(`我想基于节点 ${props.nodeId}：${goal}。只搭建节点和提示词，不生成图片、视频或音频。`,props.nodeId)
 return <Group className="tc-intent-action-group" gap={6} wrap="nowrap" align="center">
  {props.kind==='text'&&<Button className="tc-intent-film-button" variant="default" size="compact-xs" disabled={busy||!scope} leftSection={<IconMessageCircle size={13}/>} onClick={()=>{if(scope)openProductionImport({scope,replica:false,sourceNodeId:props.nodeId})}}>两步制作</Button>}
  {actions.map(action=>{const label=names[action.intent]||action.resolveLabel?.(props)||action.label,Icon=action.icon;return <Tooltip key={action.key} label={label}><ActionIcon variant="subtle" color="gray" aria-label={label} disabled={busy} onClick={()=>discuss(label)}><Icon size={16}/></ActionIcon></Tooltip>})}
 </Group>
}
