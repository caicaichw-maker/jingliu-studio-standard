import { useWorkbenchViewStore } from './workbenchViewStore'
import { IconLayoutDashboard, IconMovie, IconExternalLink } from '@tabler/icons-react'
import { openDetachedWorkbench, useDetachedWorkbench } from './detachedWorkbench'
import {useEffect,useRef,useState} from 'react'
import {toast} from '../../ui/toast'
import './workbench.css'
import './workspaceNavigation.css'

/** 画布 / 工作台模式切换，共用当前项目画布和小M对话。 */
export function CanvasViewSwitcher({ hidden = false }: { hidden?: boolean }): JSX.Element {
  const view = useWorkbenchViewStore((state) => state.view)
  const setView = useWorkbenchViewStore((state) => state.setView)
  const detached = useDetachedWorkbench(s => Boolean(s.current))
  const independent=Boolean(window.jingliuHandoff)
  const opening=useRef(false)
  const [busy,setBusy]=useState(false)
  async function openJingliu(){
    if(opening.current)return
    opening.current=true
    setBusy(true)
    try{
      const {handoffCurrentBoard}=await import('./doubao/handoffCurrentBoard')
      await handoffCurrentBoard()
    }catch(error){toast(error instanceof Error?error.message:String(error),'error')}
    finally{opening.current=false;setBusy(false)}
  }
  useEffect(()=>{
    if(!independent||hidden)return
    const open=(event:Event)=>{event.preventDefault();void openJingliu()}
    window.addEventListener('ming:open-current-jingliu',open)
    return ()=>window.removeEventListener('ming:open-current-jingliu',open)
  },[independent,hidden])
  if(independent)return (
    <div className="tc-workspace-mode-tabs" hidden={hidden} style={hidden?{display:'none'}:undefined}>
      <button type="button" className="tc-workspace-mode-tab" disabled={busy}
        title="在独立镜流打开当前项目" onClick={()=>void openJingliu()}>
        <IconExternalLink size={17} aria-hidden="true"/>{busy?'正在接入…':'打开独立镜流'}
      </button>
    </div>
  )
  return (
    <div className="tc-workspace-mode-tabs" role="group" aria-label="视图模式" style={hidden ? { visibility: 'hidden', pointerEvents: 'none' } : undefined}>
      <button
        type="button"
        className="tc-workspace-mode-tab"
        aria-label="切换到画布"
        aria-pressed={view === 'canvas'}
        data-active={view === 'canvas' ? 'true' : 'false'}
        onMouseEnter={() => { void import('./doubao/DoubaoWorkbench') }}
        onClick={() => setView('canvas')}
      >
        <IconLayoutDashboard size={17} aria-hidden="true"/>画布
      </button>
      <button
        type="button"
        className="tc-workspace-mode-tab"
        aria-label="切换到镜流"
        aria-pressed={view === 'workbench'}
        data-active={view === 'workbench' ? 'true' : 'false'}
        onMouseEnter={() => { void import('./doubao/DoubaoWorkbench') }}
        onClick={()=>setView('workbench')}
      >
        <IconMovie size={17} aria-hidden="true"/>镜流
      </button>
      {window.mingDesktop?.detachableWorkbench && <button type="button" className="tc-workspace-detach"
        title={detached ? '显示独立镜流窗口' : '在独立窗口打开镜流'} aria-label={detached ? '显示独立镜流窗口' : '在独立窗口打开镜流'}
        onClick={() => { if (openDetachedWorkbench()) setView('canvas') }}><IconExternalLink size={15}/></button>}
    </div>
  )
}
