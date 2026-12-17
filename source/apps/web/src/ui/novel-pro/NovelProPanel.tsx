import React from 'react'
import { Alert, Button, Menu, Modal, Select, Textarea } from '@mantine/core'
import { completedProIssues, type ProAssets, type ProScope, type ProStage } from '../../../../../packages/schemas/novel-pro'
import { ProductionTargetSchema, type ProductionStyle, type ProductionTarget } from '../../../../../packages/schemas/production-document'
import { useRFStore } from '../../canvas/store'
import { loadSelectedChatModel, readStoredChatModelValue } from '../chat/chatModelSelection'
import { readStoredChatModelSettings } from '../chat/useChatModelSettings'
import { chatModelSettingsPayload } from '../chat/chatModelCapabilities'
import { NovelAdaptationModeFields } from '../creative-guide/NovelAdaptationModeFields'
import { SourceInputKindFields } from '../creative-guide/SourceInputKindFields'
import { NovelVisualStylePicker } from '../creative-guide/NovelVisualStylePicker'
import { NovelTargetFields } from '../creative-guide/NovelTargetFields'
import { CreativeStepActions } from '../creative-guide/CreativeStepActionHost'
import { assertWorkbenchScope, requireWorkbenchScope } from '../../canvas/workbench/workbenchScope'
import { downloadProductionText } from '../production/productionClient'
import { useNovelPro } from './useNovelPro'
import { importProToCanvas, proDraftRequest } from './proClient'
import { NovelProReply } from './NovelProReply'
import { proTargetProblem } from './proTargetValidation'
import { proStoryboardText } from './proStoryboardText'
import '../production/productionComposer.css'
import './novelPro.css'

export function NovelProPanel({scope,brief,submitRef,onBusyChange,onAccepted}:{scope:ProScope;brief:string;submitRef:React.MutableRefObject<(()=>Promise<void>)|null>;onBusyChange:(busy:boolean)=>void;onAccepted:()=>void}):JSX.Element{
  const state=useNovelPro(scope),draft=state.draft,nodes=useRFStore(s=>s.nodes)
  const [origin,setOrigin]=React.useState<'novel'|'script'>('novel'),[mode,setMode]=React.useState<'faithful'|'reconstruct'>('faithful')
  const [source,setSource]=React.useState(''),[requirements,setRequirements]=React.useState(''),[screenplay,setScreenplay]=React.useState('')
  const [assets,setAssets]=React.useState<ProAssets|undefined>(),[style,setStyle]=React.useState<ProductionStyle|null>(null),[target,setTarget]=React.useState<ProductionTarget|null>(null)
  const [working,setWorking]=React.useState(false),[notice,setNotice]=React.useState(''),lock=React.useRef(false)
  const [editor,setEditor]=React.useState<'source'|'script'|'assets'|'target'|'history'|'notes'|null>(null)
  const [assetIndex,setAssetIndex]=React.useState(0)
  const targetProblem=proTargetProblem(target)
  const busy=working||draft?.status==='running',loading=state.loading
  React.useEffect(()=>{setScreenplay(draft?.screenplay??'')},[draft?.id,draft?.screenplay])
  React.useEffect(()=>{setAssets(draft?.assets)},[draft?.id,draft?.assets])
  React.useEffect(()=>{setStyle(draft?.visualStyle??null);setTarget(draft?.target??null)},[draft?.id])
  React.useEffect(()=>{onBusyChange(busy||loading);return()=>onBusyChange(false)},[busy,loading,onBusyChange])
  const perform=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setWorking(true);state.setError('');setNotice('');try{await action()}catch(cause:unknown){state.setError(cause instanceof Error?cause.message:String(cause))}finally{lock.current=false;setWorking(false)}}
  const selectedModel=async()=>{
    const current=requireWorkbenchScope(),selected=await loadSelectedChatModel(readStoredChatModelValue());assertWorkbenchScope(current)
    if(selected.request.field!=='modelKey')throw new Error('请选择已配置的文字模型')
    const settings=chatModelSettingsPayload(selected.option.modelKey??selected.option.modelAlias??selected.request.model,readStoredChatModelSettings())
    return{modelKey:selected.request.model,...(settings.reasoningEffort?{reasoningEffort:settings.reasoningEffort}:{})}
  }
  const generate=async(stage:ProStage)=>{
    if(!draft)throw new Error('请先提供原文或剧本')
    if(stage==='storyboard'&&targetProblem){setNotice(targetProblem);setEditor('target');return}
    const chosen=await selectedModel()
    state.setDraft(await proDraftRequest(`/drafts/${draft.id}/generate`,{stage,expectedRevision:draft.revision,...chosen,
      ...(stage!=='script'?{screenplay,visualStyle:style?{...style,referenceImageUrl:null}:undefined}:{}),
      ...(stage==='storyboard'?{assets,target:ProductionTargetSchema.parse(target)}:{}),
    }))
  }
  const create=async()=>{
    const current=requireWorkbenchScope();if(current.projectId!==scope.projectId||(current.chapterId||current.flowId)!==scope.flowId)throw new Error('画布已切换，请重新打开制作面板')
    const text=source.trim()||brief.trim();if(!text)throw new Error('请粘贴原文，或从文字节点选择')
    if(text.length>48000)throw new Error('本份原文超过48000字符，请按章节缩小本次改编范围；正文未截断，也未调用模型。')
    if(requirements.length>8000)throw new Error('补充要求超过8000字符，请精简后继续；未调用模型。')
    const created=await proDraftRequest('/drafts',{scope,origin,source:text,requirements,adaptationMode:mode})
    state.setDraft(created);onAccepted();await state.refresh()
    if(origin==='novel'){const chosen=await selectedModel();state.setDraft(await proDraftRequest(`/drafts/${created.id}/generate`,{stage:'script',expectedRevision:created.revision,...chosen}))}
  }
  const next:ProStage|'import'=!draft?'script':draft.status==='ready'?draft.stage==='script'?'assets':draft.stage==='assets'?'storyboard':'import':draft.stage
  const action=async()=>{
    if(draft&&next==='storyboard'&&targetProblem){state.setError('');setNotice(targetProblem);setEditor('target');return}
    await perform(async()=>{if(!draft)await create();else if(next==='import'){const result=await importProToCanvas(draft);setNotice(result.alreadyImported?'这份制作已导入，没有重复创建节点。':`已导入${result.createdNodeIds.length}个节点，请在画布手动生成图片或视频。`)}else await generate(next)})
  }
  React.useEffect(()=>{submitRef.current=action;return()=>{submitRef.current=null}},[action,submitRef])
  const labels={script:origin==='script'?'采用已有剧本':'生成剧本',assets:'确认剧本，提取资产',storyboard:targetProblem?'选择视频规格':'确认资产，设计分镜',import:'确认分镜，导入画布'}
  const sourceOptions=nodes.filter(n=>n.data.kind==='text'&&typeof n.data.content==='string').map(n=>({value:n.id,label:String(n.data.label||n.id)}))
  const newDraft=()=>{state.setDraft(null);setSource('');setRequirements('');setAssets(undefined);setStyle(null);setTarget(null);setEditor(null);setNotice('此前制作已保存在制作记录中。')}
  const editorTitles={source:'原文与改编设置',script:'编辑剧本',assets:'检查资产',target:'视频规格',history:'pro版制作记录',notes:'制作说明'}
  const reviewNotes=completedProIssues(draft)
  return <div className="ming-production-composer novel-pro-panel" aria-label="小说转短剧 pro版">
    <NovelProReply draft={draft}/>
    <div className="novel-pro-stepbar">
      <ol className="ming-production-steps" aria-label="pro版制作步骤">{(['script','assets','storyboard']as const).map((stage,index)=><li key={stage} aria-current={next===stage||(next==='import'&&stage==='storyboard')?'step':undefined}>{index===0?'剧本':index===1?'资产':'分镜'}</li>)}</ol>
      {reviewNotes.length>0&&<Button size="compact-xs" variant="subtle" aria-label={`查看${reviewNotes.length}项制作说明`} onClick={()=>setEditor('notes')}>说明（{reviewNotes.length}）</Button>}
      <Menu withinPortal zIndex={11000} position="bottom-end"><Menu.Target><Button size="compact-xs" variant="subtle" disabled={busy||loading}>更多</Button></Menu.Target><Menu.Dropdown>
        {screenplay&&<Menu.Item onClick={()=>setEditor('script')}>编辑剧本</Menu.Item>}
        {assets&&<Menu.Item onClick={()=>{setAssetIndex(0);setEditor('assets')}}>检查资产</Menu.Item>}
        {state.history.length>0&&<Menu.Item onClick={()=>setEditor('history')}>制作记录</Menu.Item>}
        {screenplay&&<Menu.Item onClick={()=>{void perform(()=>generate('assets'))}}>重新提取资产</Menu.Item>}
        {assets&&target&&<Menu.Item onClick={()=>{void perform(()=>generate('storyboard'))}}>重新设计分镜</Menu.Item>}
        <Menu.Item onClick={newDraft}>新建一份制作</Menu.Item>
      </Menu.Dropdown></Menu>
    </div>
    {loading?<p role="status">正在读取制作记录…</p>:busy?<p className="production-muted">{draft?.stage==='script'?'正在编写剧本':draft?.stage==='assets'?'正在提取资产':'正在设计分镜'}，正文会在上方逐字出现。</p>:!draft?<>
      <SourceInputKindFields value={origin} onChange={setOrigin} disabled={busy}/>
      <div className="novel-pro-summary-row"><p className="production-muted">{source.trim()?`已填入${source.length}字原文`:'在下方粘贴正文，模型自动识别题材。'}</p><Button size="compact-xs" variant="subtle" onClick={()=>setEditor('source')}>原文与要求</Button></div>
    </>:<>
      {next==='assets'&&<><div className="novel-pro-summary-row"><span>剧本已就绪 · {screenplay.length}字</span><Button size="compact-xs" variant="subtle" onClick={()=>setEditor('script')}>查看与编辑</Button></div><NovelVisualStylePicker compact value={style} disabled={busy} onChange={value=>setStyle(value?{...value,referenceImageUrl:null}:null)}/></>}
      {next==='storyboard'&&<><div className="novel-pro-summary-row"><span>资产已就绪 · {assets?.assets.length??0}项</span><Button size="compact-xs" variant="subtle" onClick={()=>{setAssetIndex(0);setEditor('assets')}}>查看与编辑</Button></div><div className="novel-pro-summary-row"><span className="novel-pro-truncate">{target?.aspect&&target.maxDuration?`${target.label} · ${target.aspect} · 最长${target.maxDuration}秒`:'请选择分镜的视频规格'}</span><Button size="compact-xs" variant="subtle" onClick={()=>setEditor('target')}>设置规格</Button></div></>}
      {next==='import'&&draft.storyboard&&<div className="novel-pro-summary-row"><span>{assets?.assets.length??0}项资产 · {draft.storyboard.shots.length}组分镜 · {draft.storyboard.shots.reduce((sum,shot)=>sum+shot.duration,0)}秒</span><Button size="compact-xs" variant="subtle" onClick={()=>downloadProductionText('pro版分镜.txt',proStoryboardText(draft.storyboard!))}>下载分镜</Button></div>}
      {draft.status==='failed'&&<p className="production-muted">未完成正文已保留，可在上方查看；重新请求将调用一次模型。</p>}
    </>}
    {state.error&&<Alert color="red" role="alert">{state.error}</Alert>}
    {state.connectionNotice&&<Alert color="yellow" role="status">{state.connectionNotice}</Alert>}
    {!state.error&&draft?.status==='failed'&&draft.error&&<Alert color="red" role="alert">{draft.error}</Alert>}
    {!state.error&&draft?.status==='needs_input'&&<Alert color="yellow" role="status">这一步需要补充信息，请查看上方“需要补充的信息”。</Alert>}
    {notice&&<Alert color="blue" role="status">{notice}</Alert>}
    <Modal opened={editor!==null} onClose={()=>setEditor(null)} title={editor?editorTitles[editor]:''} size="lg" centered zIndex={11000}>
      <div className="novel-pro-editor">
        {editor==='source'&&<>
          {origin==='novel'&&<NovelAdaptationModeFields value={mode} onChange={setMode} disabled={busy}/>}
          {sourceOptions.length>0&&<Select label="选择原文或剧本节点（可选）" placeholder="也可以直接粘贴正文" data={sourceOptions} searchable clearable disabled={busy} onChange={id=>{const node=nodes.find(n=>n.id===id);if(typeof node?.data.content==='string')setSource(node.data.content)}} comboboxProps={{withinPortal:true,zIndex:11070}}/>}
          <Textarea label={origin==='script'?'已有剧本':'小说原文'} value={source} onChange={event=>setSource(event.currentTarget.value)} minRows={5} maxRows={12} autosize disabled={busy} placeholder="也可直接粘贴在下方miim输入框"/>
          <Textarea label="补充要求（可选）" value={requirements} onChange={event=>setRequirements(event.currentTarget.value)} minRows={2} maxRows={4} autosize disabled={busy} placeholder="保留内容、改编范围或希望加强的方向"/>
          <p className="production-muted">长篇按章节分批，每份最多48000字符；超限提示，不会截断。已有剧本跳过改编。</p>
        </>}
        {editor==='script'&&<><Textarea aria-label="pro版剧本" value={screenplay} onChange={event=>setScreenplay(event.currentTarget.value)} autosize minRows={8} maxRows={18} disabled={busy}/><Button size="compact-xs" variant="subtle" onClick={()=>downloadProductionText('pro版剧本.txt',screenplay)}>下载剧本</Button></>}
        {editor==='assets'&&assets&&<>
          <Select label="选择资产" data={assets.assets.map((asset,index)=>({value:String(index),label:asset.name}))} value={String(assetIndex)} onChange={value=>{if(value!==null)setAssetIndex(Number(value))}} comboboxProps={{withinPortal:true,zIndex:11070}}/>
          {!!draft?.projectAssets?.length&&assets.assets[assetIndex]&&<>
            <Select label="复用项目已有资产" placeholder="本集新建" clearable searchable disabled={busy} data={draft.projectAssets.filter(item=>item.role===assets.assets[assetIndex].role).map(item=>({value:item.sourceId,label:`${item.name} · ${item.canvasName}`}))} value={assets.assets[assetIndex].reuse?.sourceId??null} onChange={sourceId=>setAssets({...assets,assets:assets.assets.map((item,i)=>i===assetIndex?{...item,reuse:sourceId?{sourceId,mode:'reuse'}:null}:item)})} comboboxProps={{withinPortal:true,zIndex:11070}}/>
            {assets.assets[assetIndex].reuse&&<Select label="使用方式" disabled={busy} data={[{value:'reuse',label:'直接使用已有图片'},{value:'reference',label:'参考旧图，生成本集新状态'}]} value={assets.assets[assetIndex].reuse!.mode} onChange={value=>{if(value==='reuse'||value==='reference')setAssets({...assets,assets:assets.assets.map((item,i)=>i===assetIndex?{...item,reuse:{...item.reuse!,mode:value}}:item)})}} comboboxProps={{withinPortal:true,zIndex:11070}}/>}
          </>}
          {assets.assets[assetIndex]&&<Textarea label={`${assets.assets[assetIndex].name}提示词`} value={assets.assets[assetIndex].prompt} onChange={event=>setAssets({...assets,assets:assets.assets.map((item,i)=>i===assetIndex?{...item,prompt:event.currentTarget.value}:item)})} minRows={8} maxRows={16} autosize disabled={busy}/>}
          <details><summary>编辑资产规划说明</summary><Textarea label="资产规划正文" value={assets.content} onChange={event=>setAssets({...assets,content:event.currentTarget.value})} minRows={4} maxRows={10} autosize disabled={busy}/></details>
        </>}
        {editor==='target'&&<><NovelTargetFields value={target} onChange={setTarget} dropdownZIndex={11070}/><p className="production-muted" role="status">{targetProblem||'规格已齐全。完成设置后，确认资产并编写分镜。'}</p><p className="production-muted">模型用于确定分镜提示词格式。本步只调用文字模型编写分镜，不生成视频。通常12—15秒一组，按剧情自然结束。</p></>}
        {editor==='history'&&<Select label="pro版制作记录" placeholder="选择已保存的制作" data={state.history.map(item=>({value:item.id,label:item.title}))} value={draft?.id??null} disabled={busy||loading} onChange={id=>{if(id)void perform(async()=>{state.setDraft(await proDraftRequest(`/drafts/${id}`));setEditor(null)})}} comboboxProps={{withinPortal:true,zIndex:11070}}/>}
        {editor==='notes'&&<><p className="production-muted">本步已完成。以下为模型附带的制作说明，可在确认资产前审阅。</p><ul className="novel-pro-notes">{reviewNotes.map((note,index)=><li key={index}>{note}</li>)}</ul></>}
        <Button size="xs" variant="default" disabled={editor==='target'&&Boolean(targetProblem)} onClick={()=>{if(editor==='target'){if(targetProblem)return;setNotice('');state.setError('')}setEditor(null)}}>完成设置</Button>
      </div>
    </Modal>
    <CreativeStepActions><Button size="xs" color="mingPurple" loading={busy} disabled={busy||loading} onClick={()=>{void action()}}>{draft&&next==='script'?'重新请求剧本':labels[next]}</Button></CreativeStepActions>
  </div>
}
