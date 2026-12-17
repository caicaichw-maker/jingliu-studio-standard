import React from 'react'
import { createPortal } from 'react-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { completedProIssues, type ProDraft } from '../../../../../packages/schemas/novel-pro'
import { useProductionReplyHost } from '../production/ProductionReply'
import '../production/productionReply.css'
import { NovelProLiveText } from './NovelProLiveText'
import { NovelProStoryboard } from './NovelProStoryboard'

export function NovelProReply({draft}:{draft:ProDraft|null}):JSX.Element|null{
  const host=useProductionReplyHost()
  if(!host||!draft)return null
  const sections=[['可阅读剧本',draft.screenplay],['资产规划',draft.assets?.content]]
  const current={script:'编写剧本',assets:'整理资产',storyboard:'设计分镜'}[draft.stage]
  const reviewNotes=completedProIssues(draft)
  const lastResult=draft.attempts.at(-1)?.result
  const pendingContent=lastResult&&typeof lastResult==='object'&&'content'in lastResult&&typeof lastResult.content==='string'?lastResult.content:''
  return createPortal(<div className="ming-production-replies novel-pro-replies" aria-label="小说转短剧 pro版结果">
    <article className="ming-production-request"><strong>小说转短剧 pro版 · 原稿</strong><details><summary>{draft.source.slice(0,100)}{draft.source.length>100?'…':''}</summary><div>{draft.source}</div></details>{draft.requirements&&<p>补充要求：{draft.requirements}</p>}</article>
    {sections.filter(([,text])=>text).map(([title,text])=><article className="ming-production-reply" key={title}><header><strong>{title}</strong><span>已保存</span></header><div className="novel-pro-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{text??''}</ReactMarkdown></div></article>)}
    {draft.storyboard&&<NovelProStoryboard value={draft.storyboard}/>}
    <NovelProLiveText draft={draft}/>
    {draft.status==='running'&&<p role="status">模型正在{current}，收到的正文会逐字显示。</p>}
    {draft.status==='needs_input'&&<article className="ming-production-reply"><strong>需要补充的信息</strong><p>{pendingContent||draft.error}</p>{pendingContent&&draft.error&&pendingContent!==draft.error&&<p>{draft.error}</p>}</article>}
    {reviewNotes.length>0&&<details className="novel-pro-review-notes"><summary>制作说明（{reviewNotes.length}项）</summary><ul>{reviewNotes.map((note,index)=><li key={index}>{note}</li>)}</ul></details>}
    {draft.status==='failed'&&draft.error&&<p className="ming-production-reply-error" role="alert">{draft.error}</p>}
  </div>,host)
}
