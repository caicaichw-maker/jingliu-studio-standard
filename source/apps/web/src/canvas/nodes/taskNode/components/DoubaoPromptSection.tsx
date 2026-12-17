import React from 'react'
import { Button, Popover, Textarea } from '@mantine/core'
import { IconAdjustmentsHorizontal } from '@tabler/icons-react'
import { createPortal } from 'react-dom'
import {PromptSection} from './PromptSection'
import {doubaoCaptionDescription, doubaoCaptionToken, formatDoubaoEditorText, splitDoubaoEditorText} from './doubaoEditorText'
import {useRFStore} from '../../../store'
import {readReferenceImageDescriptions} from '../referenceImageDescriptions'
import {buildDoubaoNodeDraft, readDoubaoOutputHintOverrides} from '../../../../ui/doubao/doubaoNodeDraft'
import {isDoubaoDesktopModel} from '../../../../ui/doubao/doubaoVideoModel'
import {saveHintDefault, subscribeHintDefaults} from '../../../../ui/doubao/doubaoHintDefaults'
import './DoubaoPromptSection.css'
import {splitDoubaoReferenceLegend} from '../../../../../../../packages/schemas/doubao-submission-text'
type Props=React.ComponentProps<typeof PromptSection>
function subscribeDraft(notify: () => void) {
 const unsubscribeCanvas = useRFStore.subscribe(notify)
 const unsubscribeDefaults = subscribeHintDefaults(notify)
 return () => { unsubscribeCanvas(); unsubscribeDefaults() }
}
/** One existing rich editor owns both reference descriptions and the screenplay prompt. */
export function DoubaoPromptSection({hintAnchor,...props}:Props & {hintAnchor?: HTMLElement | null}):JSX.Element{
 const [opened,setOpened]=React.useState(false)
 const [saveError,setSaveError]=React.useState(false)
 const projected=React.useSyncExternalStore(subscribeDraft,()=>{
  const state=useRFStore.getState()
  const target=state.nodes.find(node=>node.id===props.nodeId)
  if(!target||!isDoubaoDesktopModel(target.data.videoModel))return ''
  return JSON.stringify(buildDoubaoNodeDraft(target.id,state.nodes,state.edges))
 })
 if(!projected)return <PromptSection {...props}/>
 const draft=JSON.parse(projected) as ReturnType<typeof buildDoubaoNodeDraft>
 const urls=new Set(draft.references.map(ref=>ref.url))
 const captions=draft.referenceCaptions??[]
 const captionsByUrl=new Map(captions.map(caption=>[caption.url,caption]))
 const mentionsByCaption=new Map<string,string>()
 const items:Props['mentionItems']=(draft.editorReferences??[]).map(ref=>{
  const aliases=draft.referenceMentions?.filter(item=>item.url===ref.url).map(item=>item.token)??[]
  const caption=captionsByUrl.get(ref.url)
  if(caption){
   aliases.push(doubaoCaptionToken(caption.key))
   mentionsByCaption.set(caption.key,ref.token)
  }
  const displayName=caption?.name.trim()||caption?.label||ref.name
  return {username:ref.token,display_name:displayName,profile_picture_url:ref.url||null,source:'asset' as const,nodeId:ref.token,mentionAliases:[ref.token,...aliases],...(ref.url?{assetBinding:{url:ref.url,assetRefId:ref.token,assetName:displayName,role:'reference' as const}}:{})}
 })
 const body=splitDoubaoReferenceLegend(draft.editorPrompt??props.prompt).body
 const prompt=formatDoubaoEditorText(body,captions)
 const updateEditorText = (value: string, previous: string) => {
   if (value === previous || props.readOnly) return
   const target=useRFStore.getState().nodes.find(node=>node.id===props.nodeId)
   if (!target || !isDoubaoDesktopModel(target.data.videoModel)) return
   const before=splitDoubaoEditorText(previous,mentionsByCaption)
   const after=splitDoubaoEditorText(value,mentionsByCaption)
   const patch: Record<string, unknown>={}
   const descriptions=readReferenceImageDescriptions(target.data.referenceImageDescriptions)
   let deletedCaption=false
   for(const {key} of captions){
    const next=after.captions.get(key)
    if(next===before.captions.get(key))continue
    if(next===undefined)deletedCaption=true
    descriptions[key]=doubaoCaptionDescription(next??'')
    patch.referenceImageDescriptions=descriptions
   }
   const emptyCaretLine = deletedCaption && after.body.endsWith(before.body)
    && /^\n+$/.test(after.body.slice(0,after.body.length-before.body.length))
   if(after.body!==before.body&&!emptyCaretLine){
    patch.prompt=after.body
    props.setPrompt(after.body)
   }
   if(Object.keys(patch).length)props.onUpdateNodeData(patch)
 }
 const hints = draft.outputHints
 const scopeLabel = hints?.resolution === '720p' ? '720P · ' + draft.ratio : '跟随平台'
 const statusLabel = hints?.customized ? '此节点自定义' : hints?.hasSavedDefault ? '本机默认' : '内置默认'
 const changeOpened = (value: boolean) => { setOpened(value); setSaveError(false) }
 const updateHints = (value: string | undefined) => {
  if (!hints || props.readOnly) return
  const target = useRFStore.getState().nodes.find(node => node.id === props.nodeId)
  if (!target || !isDoubaoDesktopModel(target.data.videoModel)) return
  const overrides = readDoubaoOutputHintOverrides(target.data.doubaoOutputHintOverrides)
  if (value === undefined) delete overrides[hints.resolution]
  else overrides[hints.resolution] = value
  props.onUpdateNodeData({ doubaoOutputHintOverrides: overrides })
 }
 const footer = hints && (
  <Popover opened={opened} onChange={changeOpened} position="top-end" withinPortal zIndex={520} shadow="md" trapFocus returnFocus>
    <Popover.Target>
      <button type="button" className="doubao-hint-trigger nodrag nopan" aria-label="发送约束" aria-expanded={opened}
        title={`发送约束 · ${scopeLabel} · ${statusLabel}`}
        onClick={event=>{event.stopPropagation();changeOpened(!opened)}}><IconAdjustmentsHorizontal size={16} aria-hidden="true"/></button>
    </Popover.Target>
    <Popover.Dropdown className="doubao-hint-popover nodrag nopan nowheel" onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
      <strong>发送约束</strong> <small aria-live="polite">{scopeLabel} · {statusLabel}</small>
    <div className="doubao-output-hints__body">
      <Textarea aria-label="豆包发送约束" className="nowheel" size="xs" autosize minRows={3} maxRows={6}
        value={hints.text} readOnly={props.readOnly} onChange={event => updateHints(event.currentTarget.value)}
        placeholder="留空时不附加发送约束"/>
      <div className="doubao-output-hints__actions">
        <small>保存后，本机当前账号下使用「{scopeLabel}」的节点可共用此默认值。</small>
        {saveError && <small role="alert">未能写入本机默认，请重试。</small>}
        <Button variant="subtle" size="compact-xs" disabled={!hints.customized || props.readOnly} onClick={() => updateHints(undefined)}>恢复默认</Button>
        <Button variant="light" size="compact-xs" disabled={!hints.customized || props.readOnly} onClick={() => {
          try { saveHintDefault(hints.resolution, draft.ratio, hints.text) }
          catch { setSaveError(true); return }
          setSaveError(false)
          updateHints(undefined)
        }}>保存为默认</Button>
      </div>
    </div>
    </Popover.Dropdown>
  </Popover>
 )
 return <PromptSection {...props} footer={hintAnchor === undefined ? footer : hintAnchor && createPortal(footer,hintAnchor)} mentionItems={[...items,...props.mentionItems.filter(item=>!urls.has(item.profile_picture_url??''))]}
  prompt={prompt} libraryPrompt={body} onEditorTextChange={updateEditorText}
  promptReplacement={props.promptReplacement?{...props.promptReplacement,prompt}:undefined}/>
}
