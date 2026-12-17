import React, {useEffect, useState} from 'react'
import {Button, Loader} from '@mantine/core'
import {z} from 'zod'
import {API_BASE} from '../../api/server'

const previewReceipt=z.object({url:z.string().url(),converted:z.boolean()})

/** A playback derivative never replaces the source node or its analysis input. */
export function SourceVideoPreview({url,name}:{url:string;name:string}):JSX.Element {
  const [state,setState]=useState<{source:string;url?:string;converted?:boolean;error?:string}>({source:''})
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    setState({source:url})
    const localUpload=new URL(url).pathname.startsWith('/assets/local/uploads/user/')
    if (!localUpload) {setState({source:url,url});return()=>controller.abort()}
    void (async()=>{
      try {
        const response=await fetch(`${API_BASE}/assets/video-preview`,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({sourceUrl:url}),signal:controller.signal})
        const body:unknown=await response.json()
        if (!response.ok) throw new Error(body&&typeof body==='object'&&'message' in body?String(body.message):'视频预览准备失败')
        const result=previewReceipt.parse(body)
        if (!controller.signal.aborted) setState({source:url,...result})
      } catch (error) {
        if (!controller.signal.aborted) setState({source:url,error:error instanceof Error?error.message:String(error)})
      }
    })()
    return()=>controller.abort()
  },[url,attempt])
  const current=state.source===url?state:null
  if (current?.error) return <div className="ming-replica-output-empty" role="alert"><span>{current.error}</span><Button size="xs" variant="subtle" color="gray" onClick={()=>setAttempt(value=>value+1)}>重新准备预览</Button></div>
  if (!current?.url) return <div className="ming-replica-output-empty" role="status"><Loader size="sm" color="gray"/><span>正在准备可播放预览…</span><p>原文件保留，准备完成后即可播放。</p></div>
  const fail=()=>setState({source:url,error:'浏览器未能解码视频画面，请重新准备预览或导入H.264视频。'})
  return <><video key={current.url} className="ming-replica-source-video" src={current.url} controls playsInline preload="metadata" aria-label={`原片预览：${name}`}
    onError={fail} onLoadedMetadata={event=>{if (!event.currentTarget.videoWidth || !event.currentTarget.videoHeight) fail()}}/>
    {current.converted && <p>兼容预览 · 原文件保留</p>}</>
}
