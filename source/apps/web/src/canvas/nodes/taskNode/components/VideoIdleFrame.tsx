import React from 'react'
import { videoPreviewFrameCache, type DecodedPreviewFrame } from '../../../../domain/resource-runtime/services/decodedPreviewFrameCache'

/** Reuses decoded still pixels across viewport culling and zoom/focus remounts. */
export function VideoIdleFrame({src,label,className,style}:{src:string;label:string;className?:string;style?:React.CSSProperties}):JSX.Element {
  const canvasRef=React.useRef<HTMLCanvasElement>(null)
  const pendingFrame=React.useRef<{video:HTMLVideoElement;id:number}|null>(null)
  const [captured,setCaptured]=React.useState<{src:string;frame:DecodedPreviewFrame}|null>(null)
  const [failure,setFailure]=React.useState<{src:string;message:string}|null>(null)
  const frame=captured?.src===src?captured.frame:videoPreviewFrameCache.get(src)
  const error=failure?.src===src?failure.message:null
  const report=React.useCallback((cause:unknown)=>{
    const message=cause instanceof Error?cause.message:String(cause)
    console.error('[video-preview-frame]',message);setFailure({src,message})
  },[src])
  React.useLayoutEffect(()=>{
    if(!frame||!canvasRef.current)return
    try{videoPreviewFrameCache.paint(src,frame,canvasRef.current)}catch(cause){report(cause)}
  },[frame,report,src])
  React.useLayoutEffect(()=>()=>{
    const pending=pendingFrame.current
    if(pending)pending.video.cancelVideoFrameCallback(pending.id)
    pendingFrame.current=null
  },[src])
  const capture=(video:HTMLVideoElement)=>{
    if(!video.isConnected)return
    if(video.getAttribute('src')!==src)return
    if(video.currentSrc&&video.currentSrc!==new URL(src,video.ownerDocument.baseURI).href)return
    try{const next=videoPreviewFrameCache.captureVideo(src,video);if(next)setCaptured({src,frame:next})}catch(cause){report(cause)}
  }
  const remember=(event:React.SyntheticEvent<HTMLVideoElement>)=>{
    const video=event.currentTarget
    if(pendingFrame.current)return
    if(typeof video.requestVideoFrameCallback==='function'){
      const pending={video,id:0};pendingFrame.current=pending
      pending.id=video.requestVideoFrameCallback(()=>{pendingFrame.current=null;capture(video)})
    }else capture(video)
  }
  return <>
    {frame?<canvas ref={canvasRef} className={className} role="img" aria-label={label} data-video-still="cached" style={style}/>
      :<video className={className} src={src} aria-label={label} muted playsInline preload="metadata" onLoadedData={remember} onSeeked={remember} style={style}/>}
    {error&&<span role="status" style={{position:'absolute',inset:'auto 6px 6px',zIndex:2,fontSize:11,color:'#fff',background:'#24272e'}}>{error}</span>}
  </>
}
