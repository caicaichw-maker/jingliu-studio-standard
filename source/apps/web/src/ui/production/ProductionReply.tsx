import React from 'react'
import {createPortal} from 'react-dom'
import type {ProductionDraft} from './productionClient'
import './productionReply.css'

const ReplyHost=React.createContext<HTMLElement|null>(null)
export function useProductionReplyHost():HTMLElement|null{return React.useContext(ReplyHost)}
export function ProductionReplyProvider({host,children}:{host:HTMLElement|null;children:React.ReactNode}):JSX.Element{return <ReplyHost.Provider value={host}>{children}</ReplyHost.Provider>}

export function ProductionReply({draft}:{draft:ProductionDraft|null}):JSX.Element|null{
 const host=React.useContext(ReplyHost)
 const busy=draft?.status==='script_running'||draft?.status==='json_running'
 const script=draft?.liveOutput?.step==='script'&&busy?draft.liveOutput.text:draft?.screenplay??''
 const json=draft?.status==='json_ready'?draft.rawJSON:draft?.liveOutput?.step==='json'?draft.liveOutput.text:draft?.rawJSON??''
 if(!host||!draft)return null
 const partial=draft.status==='failed'?draft.liveOutput?.text??'':''
 return createPortal(<div className="ming-production-replies" aria-label="miim制作对话">
  <article className="ming-production-request"><strong>你提供的{draft.origin==='replica'?'制作要求':draft.origin==='script'?'剧本':'小说'}</strong><details><summary>{draft.sourceText.slice(0,100)}{draft.sourceText.length>100?'…':''}</summary><div>{draft.sourceText}</div></details></article>
  {(script||draft.status==='script_running')&&<article className="ming-production-reply"><header><strong>miim · {draft.origin==='replica'?'原片拆解':'可阅读剧本'}</strong><span>{draft.status==='script_running'?script?'正在返回正文…':'等待模型返回正文…':'已保存'}</span></header><div className="ming-production-reply-text">{script}</div></article>}
  {(json||draft.status==='json_running')&&<article className="ming-production-reply"><header><strong>miim · 制作 JSON</strong><span>{draft.status==='json_running'?json?'正在返回正文…':'等待模型返回正文…':draft.status==='json_ready'?'已完成校验':'已保留候选'}</span></header><pre className="ming-production-reply-json">{json}</pre></article>}
  {partial&&draft.liveOutput?.step==='script'&&<article className="ming-production-reply"><strong>miim · 已保留的未完成正文</strong><div className="ming-production-reply-text">{partial}</div></article>}
  {draft.error&&<p className="ming-production-reply-error" role="alert">{draft.error}</p>}
 </div>,host)
}
