import { useEffect, useRef, useState } from 'react'
import { useQuicklookSheet } from './useQuicklookSheet'
import { IconArrowsHorizontal } from '@tabler/icons-react'
export type ShotMediaInfo = {url:string;width:number;height:number;duration:number}
const time=(seconds:number)=>`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(Math.floor(seconds%60)).padStart(2,'0')}`
/** Load on first visibility, retain the decoded frame across scrolling, and seek only while visible. */
export function ShotQuicklook({url,label,visible,disabled,onMetadata,onLocate,overview=false,playing=false,onStopped,poster}:{url:string;label:string;visible:boolean;disabled:boolean;onMetadata:(info:ShotMediaInfo)=>void;onLocate:(seconds:number)=>void;overview?:boolean;playing?:boolean;onStopped?:()=>void;poster?:string}) {
  const ref=useRef<HTMLVideoElement>(null),desired=useRef(0),timer=useRef<ReturnType<typeof setTimeout>>(),lastSeek=useRef(0)
  const [duration,setDuration]=useState(0),[at,setAt]=useState(0),[failed,setFailed]=useState(false)
  const [hovered,setHovered]=useState(false)
  const useSheet=overview&&Boolean(window.mingDesktop?.quicklookSheet)
  const sheet=useQuicklookSheet(url,duration,useSheet&&hovered&&visible&&!disabled&&!playing)
  const showingSheet=()=>sheet.canvas.current?.hidden===false
  const [loadedUrl,setLoadedUrl]=useState<string|null>(visible?url:null)
  useEffect(()=>{if(visible)setLoadedUrl(url)},[visible,url])
  useEffect(()=>{desired.current=0;setAt(0);setDuration(0);setFailed(false);return ()=>{clearTimeout(timer.current);timer.current=undefined}},[url])
  useEffect(()=>{if(!visible||disabled){clearTimeout(timer.current);timer.current=undefined;setHovered(false)}},[visible,disabled])
  const stopped=useRef(onStopped)
  stopped.current=onStopped
  useEffect(()=>{
    const video=ref.current
    if(!video)return
    if(!playing||!visible){if(!video.paused)video.pause();if(playing&&!visible)stopped.current?.();return}
    let current=true
    void video.play().catch(()=>{if(current){setFailed(true);stopped.current?.()}})
    return ()=>{current=false;if(!video.paused)video.pause()}
  },[playing,visible,url])
  function flush(){
    timer.current=undefined
    const video=ref.current
    if(!video||playing||disabled||!visible||showingSheet()||!Number.isFinite(video.duration)||video.duration<=0||video.seeking)return
    const next=Math.max(0,Math.min(video.duration-.04,desired.current))
    desired.current=next
    lastSeek.current=Date.now()
    if(Math.abs(video.currentTime-next)>.02)video.currentTime=next
  }
  function request(seconds:number){desired.current=seconds;if(timer.current!==undefined)return;timer.current=setTimeout(flush,Math.max(0,100-(Date.now()-lastSeek.current)))}
  function preview(target:number){
    const seconds=Math.min(duration,Math.max(0,target))
    if(useSheet&&sheet.draw(seconds)){desired.current=seconds;setAt(Math.min(23,Math.floor(seconds/duration*24))*duration/24)}
    else request(seconds)
  }
  return <button type="button" className={overview?"dw-shot-quicklook dw-tile-cover":"dw-shot-quicklook"} aria-label={overview?`查看分镜：${label}`:`快览${label}，点击定位审片`} disabled={disabled} onClick={()=>onLocate(showingSheet()?desired.current:ref.current?.currentTime||0)}
    onPointerEnter={event=>{if(useSheet&&event.pointerType!=='touch')setHovered(true)}}
    onPointerLeave={()=>{setHovered(false);clearTimeout(timer.current);timer.current=undefined;if(showingSheet()){sheet.canvas.current!.hidden=true;request(desired.current)}}}
    onPointerMove={event=>{if(playing||event.pointerType==='touch'||!duration)return;const rect=event.currentTarget.getBoundingClientRect();if(rect.width)preview((event.clientX-rect.left)/rect.width*duration)}}
    onKeyDown={event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();preview((showingSheet()?desired.current:ref.current?.currentTime||0)+(event.key==='ArrowRight'?1:-1))}}}>
    {(visible||loadedUrl===url)&&<video key={url} ref={ref} src={url} poster={poster} muted={!playing} playsInline onEnded={()=>stopped.current?.()} preload="metadata" onError={()=>setFailed(true)} onLoadedMetadata={event=>{const v=event.currentTarget;if(v.videoWidth>0&&v.videoHeight>0&&Number.isFinite(v.duration)&&v.duration>0){setDuration(v.duration);onMetadata({url,width:v.videoWidth,height:v.videoHeight,duration:v.duration});if(desired.current>0)request(desired.current)}}}
      onSeeked={event=>{setAt(event.currentTarget.currentTime);if(!playing&&!showingSheet()&&Math.abs(event.currentTarget.currentTime-desired.current)>.06)request(desired.current)}} aria-hidden="true"/>}
    {useSheet&&<canvas ref={sheet.canvas} hidden aria-hidden="true" className="dw-quicklook-sheet"/>}
    {failed?<span className="dw-shot-media-error">视频读取失败，点击定位原分镜</span>:<span className="dw-quicklook-caption"><span><IconArrowsHorizontal size={13}/>{overview?'移动快览':'移动快览 · 点击定位'}</span>{!overview&&<time>{time(at)} / {duration?time(duration):'读取中'}</time>}</span>}
    {duration>0&&<span className="dw-quicklook-cursor" style={{left:`${at/duration*100}%`}} aria-hidden="true"/>}
  </button>
}
