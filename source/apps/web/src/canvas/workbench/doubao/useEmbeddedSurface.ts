import { surfaceBlocked, useNativeInsets } from './nativeSurfaceLayout'
import { useWorkbenchWindow } from '../detachedWorkbench'
import { useEffect, useRef, useState } from 'react'
import { currentDoubaoCanvasScope } from '../../../ui/doubao/doubaoCanvasScope'
import { desktopCanvasId } from '../../../../../../packages/schemas/video-generation'
import type { WorkbenchAppearance } from './workbenchAppearanceStore'
let placements: Promise<unknown> = Promise.resolve()
export function useEmbeddedSurface(active: boolean, appearance: WorkbenchAppearance, railWidth?: number, browser = false, accountRail = false, reactRail = false) {
 const display=useWorkbenchWindow()
 const ref=useRef<HTMLDivElement>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0)
 const pageRef=useRef<HTMLDivElement>(null)
 useNativeInsets(ref,active&&(!reactRail||browser),railWidth,browser)
 const current=useRef({appearance,railWidth,browser,accountRail,reactRail})
 current.current={appearance,railWidth,browser,accountRail,reactRail}
 const requestMeasure=useRef<()=>void>(()=>{})
 useEffect(()=>{
  const bridge=window.mingDesktop?.doubaoPlacement
  if(!bridge){setError('视频工作台需要在新版桌面客户端内打开。');return}
  let disposed=false,measureTimer: number | undefined,lastInput=''
  const send=(visible:boolean)=>{
   const rect=ref.current?.getBoundingClientRect(),scope=currentDoubaoCanvasScope()
   const page=pageRef.current?.getBoundingClientRect()
   const {appearance,railWidth,accountRail,reactRail}=current.current
   const input:Parameters<typeof bridge>[0]=visible&&rect?{
    ...(accountRail?{accountRail,reactRail}:{}),...(display!==window?{detached:true}:{}),visible:true,light:appearance==='light',appearance,
    context:scope?{projectId:scope.projectId,episodeId:desktopCanvasId(scope)}:undefined,
    bounds:{x:rect.left,y:rect.top,width:rect.width,height:rect.height,railWidth,
     ...(page&&page.width>0&&page.height>0?{page:{x:page.left-rect.left,y:page.top-rect.top,width:page.width,height:page.height}}:{})},
   }:{visible:false,light:appearance==='light',appearance}
   const serialized=JSON.stringify(input)
   if(serialized===lastInput)return
   lastInput=serialized
   placements=placements.catch(()=>undefined).then(async()=>{
    if(disposed||lastInput!==serialized)return
    try{await bridge(input)}
    catch(err){
     // 兼容尚未重启桌面主进程时的旧校验：若主进程暂未识别 charcoal，则平滑回退传 dark
     if(input.appearance==='charcoal'){await bridge({...input,appearance:'dark'})}
     else{throw err}
    }
   })
   void placements.then(()=>{if(!disposed&&lastInput===serialized)setError('')},(failure:unknown)=>{
    if(!disposed&&lastInput===serialized)setError(failure instanceof Error?failure.message:String(failure))
   })
  }
  // Native placement must run even before the adopted document paints its first frame.
  const measure=()=>{
   if(measureTimer!==undefined)return
   measureTimer=window.setTimeout(()=>{
    measureTimer=undefined
    if(disposed)return
    const area=ref.current?.getBoundingClientRect()
    const blocked=area && (!current.current.reactRail||current.current.browser) && surfaceBlocked(display.document,area,current.current.railWidth,current.current.browser)
    send(active&&!blocked)
   },16)
  }
  const observer=new ResizeObserver(measure)
  const mutations=new MutationObserver(records=>{
   if(records.some(record=>record.type==='childList' || (record.target as Element).matches(
    '[role=dialog],[role=menu],[role=listbox],[role=tooltip],.mantine-Popover-dropdown,[data-native-overlay],dialog,[popover]'
   )))measure()
  })
  if(ref.current)observer.observe(ref.current)
  if(pageRef.current)observer.observe(pageRef.current)
  mutations.observe(display.document.body,{childList:true,subtree:true,attributes:true,
    attributeFilter:['hidden','open','style','data-open','aria-hidden']})
  display.document.addEventListener('transitionend',measure,true)
  display.document.addEventListener('animationend',measure,true)
  const restore=()=>{lastInput='';measure()}
  const restoreVisible=()=>{if(display.document.visibilityState==='visible')restore()}
  requestMeasure.current=restore
  display.addEventListener('resize',measure)
  display.addEventListener('ming:restore-placement',restore)
  display.addEventListener('focus',restoreVisible)
  display.document.addEventListener('visibilitychange',restoreVisible)
  measure()
  return()=>{
   disposed=true;requestMeasure.current=()=>{};window.clearTimeout(measureTimer)
   observer.disconnect();mutations.disconnect()
   display.document.removeEventListener('transitionend',measure,true)
   display.document.removeEventListener('animationend',measure,true)
   display.removeEventListener('resize',measure)
   display.removeEventListener('ming:restore-placement',restore)
   display.removeEventListener('focus',restoreVisible)
   display.document.removeEventListener('visibilitychange',restoreVisible)
   placements=placements.catch(()=>undefined).then(()=>bridge({visible:false,light:false}))
   void placements.catch((failure:unknown)=>console.error('[embedded-workbench]',failure))
  }
 },[active,display])
 useEffect(()=>requestMeasure.current(),[revision,appearance,railWidth,browser,accountRail,reactRail])
 return{ref,pageRef,error,reveal:()=>setRevision(value=>value+1)}
}
