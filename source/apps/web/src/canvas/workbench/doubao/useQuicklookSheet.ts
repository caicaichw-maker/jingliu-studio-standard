import { useEffect, useRef } from 'react'

/** Decode a contact sheet only for the hovered local clip. The video remains the playback source. */
export function useQuicklookSheet(url:string,duration:number,active:boolean) {
  const canvas=useRef<HTMLCanvasElement>(null)
  const image=useRef<HTMLImageElement|null>(null)
  const target=useRef<number|null>(null)
  const lastFrame=useRef(-1)
  function draw(seconds:number) {
    target.current=seconds
    const element=canvas.current, sheet=image.current
    if(!element||!sheet||duration<=0)return false
    const frame=Math.max(0,Math.min(23,Math.floor(seconds/duration*24)))
    if(lastFrame.current===frame)return true
    const ctx=element.getContext('2d')
    if(!ctx)return false
    const w=sheet.naturalWidth/6,h=sheet.naturalHeight/4
    if(element.width!==w||element.height!==h){element.width=w;element.height=h}
    ctx.drawImage(sheet,frame%6*w,Math.floor(frame/6)*h,w,h,0,0,w,h)
    element.hidden=false
    lastFrame.current=frame
    return true
  }
  useEffect(()=>{
    const element=canvas.current
    const read=window.mingDesktop?.quicklookSheet
    if(!active||duration<=0||!element||!read)return
    let live=true
    const timer=setTimeout(async()=>{
      try{
        const src=await read(url,duration)
        if(!live||!src)return
        const sheet=new Image()
        sheet.src=src
        await sheet.decode()
        if(!live)return
        image.current=sheet
        if(target.current!==null)draw(target.current)
      }catch(error){if(live)console.warn('分镜快览图未载入，继续使用原片',error)}
    },100)
    return ()=>{
      live=false
      clearTimeout(timer)
      image.current=null
      lastFrame.current=-1
      target.current=null
      element.hidden=true
    }
  },[active,url,duration])
  return {canvas,draw}
}
