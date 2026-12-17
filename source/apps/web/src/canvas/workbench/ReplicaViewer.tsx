import React,{useState} from 'react'
import {Button} from '@mantine/core'
import {IconArrowsMaximize,IconEdit,IconMovie,IconPlayerPlay} from '@tabler/icons-react'
import type {WorkbenchItem} from './workbenchModel'
import {SourceVideoPreview} from './SourceVideoPreview'
import {workbenchMedia} from './WorkbenchCard'
import {useUIStore} from '../../ui/uiStore'

export function ReplicaViewer({item,source,readOnly,pending,onGenerate,onEdit}:{
  item:WorkbenchItem|null;source:WorkbenchItem|null;readOnly:boolean;pending:boolean;
  onGenerate:(id:string)=>void;onEdit:(id:string)=>void;
}):JSX.Element {
  const [tab,setTab]=useState<'media'|'prompt'>('media')
  const current=item??source,media=current?workbenchMedia(current):null
  return <section className="ming-cut-viewer" aria-label="视频预览与提示词">
    <header className="ming-cut-viewer__head"><strong>{current?.label||'视频预览'}</strong>
      {current?.text&&<div className="ming-cut-toggle" role="group" aria-label="预览内容">
        <button type="button" aria-pressed={tab==='media'} onClick={()=>setTab('media')}>画面</button>
        <button type="button" aria-pressed={tab==='prompt'} onClick={()=>setTab('prompt')}>提示词 / 内容</button>
      </div>}
      {media&&<Button variant="subtle" color="gray" size="compact-xs" aria-label="放大预览" onClick={()=>useUIStore.getState().openPreview({...media,name:current!.label})}><IconArrowsMaximize size={15}/></Button>}
    </header>
    <div className="ming-cut-screen">
      {current&&(tab==='prompt'||!media)&&current.text
        ? <article className="ming-cut-document" aria-label={`${current.label}的完整内容`}>{current.text}</article>
        : current?.videoUrl ? current.id===source?.id
          ? <SourceVideoPreview key={current.videoUrl} url={current.videoUrl} name={current.label}/>
          : <video key={current.videoUrl} src={current.videoUrl} controls playsInline preload="metadata" aria-label={`成果预览：${current.label}`}/>
        : current?.imageUrl ? <img src={current.imageUrl} alt={current.label}/>
        : current?.audioUrl ? <audio src={current.audioUrl} controls aria-label={current.label}/>
        : <div className="ming-cut-empty"><IconMovie size={42} stroke={1.1}/><h2>{pending||current?.busy?'视频正在生成':'在这里预览你的复刻视频'}</h2>
          <p>{pending||current?.busy?'任务会继续运行，你可以添加下一批素材。':current?'本节点尚无媒体结果，可先查看提示词。':'一次导入原片和产品资料，先看清镜头，再开始创作。'}</p></div>}
    </div>
    <footer className="ming-cut-viewer__foot">
      <span>{current?current.id===source?.id?'原片 · 真实素材':current.busy||pending?'媒体任务进行中':media?'已生成成果':'节点内容已保存':'等待导入原片'}</span>
      <div>{current&&!readOnly&&<Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconEdit size={14}/>} onClick={()=>onEdit(current.id)}>在画布编辑</Button>}
        {current?.canGenerate&&current.id!==source?.id&&!readOnly&&<Button size="compact-xs" color="gray" variant="light" loading={pending||current.busy} leftSection={<IconPlayerPlay size={13}/>} onClick={()=>onGenerate(current.id)}>{media?'重新生成':'手动生成'}</Button>}</div>
    </footer>
    {current?.error&&<p className="ming-cut-error" role="alert">{current.error}</p>}
  </section>
}
