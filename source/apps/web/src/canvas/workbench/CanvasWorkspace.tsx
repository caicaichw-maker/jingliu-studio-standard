import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useUIStore } from '../../ui/uiStore'
import { useDetachedWorkbench, workbenchScopeKey, workbenchWindowTitle, WorkbenchDisplay, closeDetachedWorkbench } from './detachedWorkbench'
import { STUDIO_BRAND } from '../../config/studioBrand'
import { Button, Loader } from '@mantine/core'
import { useRFStore } from '../store'
import { useWorkbenchViewStore } from './workbenchViewStore'
import { useWorkbenchAppearanceStore } from './doubao/workbenchAppearanceStore'
import './workbench.css'

const CanvasWorkbench = React.lazy(() => import('./doubao/DoubaoWorkbench'))

class PipelineBoundary extends React.Component<React.PropsWithChildren<{ active: boolean }>, { error: string | null }> {
  state: { error: string | null } = { error: null }

  static getDerivedStateFromError(error: Error) { return { error: error.message } }

  render() {
    if (!this.state.error) return this.props.children
    if (!this.props.active) return null
    return (
      <div className="tc-workbench-loading" role="alert">
        <strong className="tc-workbench-loading__title">视频工作台加载失败</strong>
        <span className="tc-workbench-loading__error">{this.state.error}</span>
        <Button className="tc-workbench-loading__back" onClick={() => useWorkbenchViewStore.getState().setView('canvas')}>返回画布</Button>
        <Button className="tc-workbench-loading__reload" variant="subtle" onClick={() => window.location.reload()}>重新加载页面</Button>
      </div>
    )
  }
}

/** Both views share one graph; the canvas keeps its viewport and execution lifecycle. */
export function CanvasWorkspace({ children }: React.PropsWithChildren): JSX.Element {
  if(window.jingliuHandoff)return <div className="tc-canvas-workspace" data-view="canvas">
    <div className="tc-workspace-face tc-workspace-face--canvas">{children}</div>
  </div>
  return <EmbeddedCanvasWorkspace>{children}</EmbeddedCanvasWorkspace>
}

function EmbeddedCanvasWorkspace({ children }: React.PropsWithChildren): JSX.Element {
  const view = useWorkbenchViewStore((state) => state.view)
  const appearance = useWorkbenchAppearanceStore((state) => state.appearance)
  const provenance = useRFStore((state) => state.graphProvenanceKey)
  const [visited, setVisited] = useState(view === 'workbench')
  const [settledView, setSettledView] = useState(view)
  const rootRef = useRef<HTMLDivElement>(null)
  const detached = useDetachedWorkbench(s => s.current)
  const scopeKey = useUIStore(() => workbenchScopeKey())
  const popup = detached?.scope === scopeKey ? detached.popup : null
  const title = useUIStore(workbenchWindowTitle)
  useLayoutEffect(() => { if (popup) popup.document.title = title }, [popup, title])
  const slot = useRef<HTMLDivElement>(null)
  const [mount] = useState(() => document.createElement('div'))
  useLayoutEffect(() => {
    mount.className = 'tc-workspace-face tc-workspace-face--pipeline'
    mount.dataset.workbenchAppearance = appearance
    if (popup) {
      popup.document.documentElement.dataset.mingWorkbench = appearance
      popup.document.documentElement.dataset.mantineColorScheme = appearance
    }
    const parent = popup?.document.body ?? slot.current
    if (parent && mount.parentNode !== parent) parent.appendChild(mount)
  }, [popup, appearance, mount])
  useLayoutEffect(() => {
    if (detached && scopeKey !== detached.scope) closeDetachedWorkbench(true)
  }, [detached, scopeKey])
  useLayoutEffect(() => () => {
    closeDetachedWorkbench(true)
    mount.remove()
  }, [mount])
  useLayoutEffect(()=>{if(view==='workbench')document.documentElement.dataset.mingWorkbench=appearance;else delete document.documentElement.dataset.mingWorkbench;return()=>{delete document.documentElement.dataset.mingWorkbench}},[view,appearance])

  useEffect(() => {
    if (popup || view === 'workbench') setVisited(true)
    if (view === settledView) return
    const cube = rootRef.current?.querySelector('.tc-workspace-cube')
    const settle = () => setSettledView(view)
    const onEnd = (event: Event) => { if (event.target === cube) settle() }
    cube?.addEventListener('animationend', onEnd)
    const timer = window.setTimeout(settle, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 760)
    return () => {
      cube?.removeEventListener('animationend', onEnd)
      window.clearTimeout(timer)
    }
  }, [view, settledView, popup])

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const measure = () => root.style.setProperty('--tc-cube-depth', `${root.clientWidth / 2}px`)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={rootRef} className="tc-canvas-workspace" data-view={view} data-turning={view !== settledView}>
      <div className="tc-workspace-cube">
        <div className="tc-workspace-face tc-workspace-face--canvas" aria-hidden={view !== 'canvas'}
          {...(view !== 'canvas' ? { inert: '' } : {})}>
          {children}
        </div>
        <div className="tc-workspace-face tc-workspace-face--pipeline" data-workbench-appearance={appearance} aria-hidden={view !== 'workbench'}
          {...(view !== 'workbench' ? { inert: '' } : {})}>
          <div ref={slot} />
        </div>
      </div>
      {(visited || popup || view === 'workbench') && createPortal(
        <WorkbenchDisplay.Provider value={popup}>
          {popup && <header className="tc-detached-toolbar"><div className="tc-detached-caption">
            <img src={STUDIO_BRAND.markUrl} width={16} height={16} alt=""/><strong title={title}>{title}</strong>
          </div><button type="button" className="tc-workspace-dock" aria-label="收回到画布"
            onClick={() => { if (closeDetachedWorkbench()) { useWorkbenchViewStore.getState().setView('workbench'); window.focus() } }}>
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6M20 4l-9 9m0-5v5h5"/>
            </svg>
            <span className="tc-workspace-dock-tip" aria-hidden="true">收回到画布</span>
          </button></header>}
          <PipelineBoundary key={provenance} active={Boolean(popup) || view === 'workbench'}>
            <Suspense fallback={<div className="tc-workbench-loading" role="status"><Loader size="sm" />正在加载镜流…</div>}>
              <CanvasWorkbench active={Boolean(popup) || (view === 'workbench' && view === settledView)} />
            </Suspense>
          </PipelineBoundary>
        </WorkbenchDisplay.Provider>, mount)}
    </div>
  )
}
