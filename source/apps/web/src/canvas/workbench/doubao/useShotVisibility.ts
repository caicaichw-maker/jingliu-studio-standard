import { useWorkbenchWindow } from '../detachedWorkbench'
import { useEffect, useRef, useState } from 'react'
export function useShotVisibility() {
  const display=useWorkbenchWindow()
  const ref=useRef<HTMLElement>(null)
  const [visible,setVisible]=useState(false)
  useEffect(()=>{
    if(!ref.current)return
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:'80px'})
    observer.observe(ref.current)
    return ()=>observer.disconnect()
  },[display])
  return {ref,visible}
}
