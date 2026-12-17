import React from 'react'
import {Button,Popover,Stack,Text,TextInput} from '@mantine/core'
import type {OrderedUpstreamReferenceItem} from '../upstreamReferences'
import {readReferenceImageDescriptions,type ReferenceImageDescriptions as Descriptions} from '../referenceImageDescriptions'

/** Names belong to this video, so explaining a reference does not rename its source asset. */
export function ReferenceImageDescriptions({items,value,onChange}:{items:OrderedUpstreamReferenceItem[];value:unknown;onChange:(value:Descriptions)=>void}):JSX.Element|null{
 const images=items.filter(item=>item.sourceKind!=='video'),descriptions=readReferenceImageDescriptions(value)
 if(!images.length)return null
 return <div className="nodrag nopan" onPointerDown={event=>event.stopPropagation()}>
  <Popover width={300} position="bottom-start" withinPortal>
   <Popover.Target><Button size="compact-xs" variant="subtle" color="gray">参考图名称 / 用途</Button></Popover.Target>
   <Popover.Dropdown className="nodrag nopan" onPointerDown={event=>event.stopPropagation()}>
    <Stack gap="sm" style={{maxHeight:360,overflowY:'auto'}}>
     <Text size="xs" c="dimmed">未命名也能读取图片。可按缩略图编号描述；需要固定身份时，在这里填写别名，不必改图片节点名称。</Text>
     {images.map((item,index)=><Stack key={item.sourceNodeId} gap={4}>
      <Text size="xs" fw={600}>参考图{index+1} · {item.label||'未命名图片'}</Text>
      <TextInput size="xs" label={`参考图${index+1}名称（可选）`} placeholder="例如：主角小猫 / 商品" maxLength={120} value={descriptions[item.sourceNodeId]?.name??''} onChange={event=>onChange({...descriptions,[item.sourceNodeId]:{...descriptions[item.sourceNodeId],usage:descriptions[item.sourceNodeId]?.usage??'',name:event.currentTarget.value}})}/>
      <TextInput size="xs" label={`参考图${index+1}用途（可选）`} placeholder="例如：只参考外形，不继承背景" maxLength={500} value={descriptions[item.sourceNodeId]?.usage??''} onChange={event=>onChange({...descriptions,[item.sourceNodeId]:{...descriptions[item.sourceNodeId],name:descriptions[item.sourceNodeId]?.name??'',usage:event.currentTarget.value}})}/>
     </Stack>)}
    </Stack>
   </Popover.Dropdown>
  </Popover>
 </div>
}
