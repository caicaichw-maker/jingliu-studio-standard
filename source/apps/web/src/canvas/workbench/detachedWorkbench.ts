import { createContext, useContext } from 'react'
import { create } from 'zustand'
import { useUIStore } from '../../ui/uiStore'
import { currentDoubaoCanvasScope } from '../../ui/doubao/doubaoCanvasScope'
import { toast } from '../../ui/toast'

export const WorkbenchDisplay = createContext<Window | null>(null)
export const useWorkbenchWindow = () => useContext(WorkbenchDisplay) ?? window

type DraftGuard = { flush: () => boolean; text: () => string }
let guard: DraftGuard | null = null
export function registerTimelineGuard(next: DraftGuard) {
  guard = next
  return () => { if (guard === next) guard = null }
}

type Detached = { popup: Window; scope: string; finish: () => void }
export const useDetachedWorkbench = create<{ current: Detached | null }>(() => ({ current: null }))
export function workbenchScopeKey() {
  const scope = currentDoubaoCanvasScope()
  return scope ? JSON.stringify([scope.projectId, scope.kind, scope.canvasId]) : ''
}

export function workbenchWindowTitle(state: ReturnType<typeof useUIStore.getState>) {
  const project = state.currentProject?.name?.trim()
  const canvas = state.currentChapter?.chapterTitle?.trim() || state.currentFlow.name?.trim()
  return [...new Set(['镜流', project, canvas].filter(Boolean))].join(' · ')
}

function mirrorStyles(target: Document) {
  const pairs = new Map<Element, Element>()
  const sync = () => {
    const sources = [...document.head.querySelectorAll('link[rel="stylesheet"],style')]
    for (const [source, copy] of pairs) {
      if (!sources.includes(source)) { copy.remove(); pairs.delete(source) }
    }
    for (const source of sources) {
      const copy = pairs.get(source)
      if (copy) {
        if (copy.textContent !== source.textContent) copy.textContent = source.textContent
      } else {
        const clone = source.cloneNode(true) as Element
        target.head.appendChild(clone)
        pairs.set(source, clone)
      }
    }
  }
  sync()
  const observer = new MutationObserver(sync)
  observer.observe(document.head, { childList: true, subtree: true, characterData: true })
  return () => observer.disconnect()
}

export function focusDetachedWorkbench(popup: Window) {
  if (window.mingDesktop?.focusDetachedWorkbench) window.mingDesktop.focusDetachedWorkbench()
  else popup.focus()
}

export function openDetachedWorkbench() {
  const current = useDetachedWorkbench.getState().current
  if (current && !current.popup.closed) { focusDetachedWorkbench(current.popup); return true }
  const scope = workbenchScopeKey()
  if (!scope) { toast('请先打开项目画布', 'info'); return false }
  const popup = window.open('about:blank', 'ming-jingliu', 'popup,width=1280,height=800')
  if (!popup) { toast('镜流窗口未能打开，请重新打开桌面客户端后再试。', 'error'); return false }
  const doc = popup.document, state = useUIStore.getState()
  doc.title = workbenchWindowTitle(state)
  const base = doc.createElement('base')
  base.href = document.baseURI
  doc.head.appendChild(base)
  doc.documentElement.lang = document.documentElement.lang || 'zh-CN'
  doc.body.className = 'tc-detached-workbench'
  for (const key of ['mingWorkbench', 'mantineColorScheme'] as const) {
    const value = document.documentElement.dataset[key]
    if (value) doc.documentElement.dataset[key] = value
  }
  doc.documentElement.style.background = 'transparent'
  doc.body.style.margin = '0'
  doc.body.style.background = 'transparent'
  const stop = mirrorStyles(doc)
  function finish() {
    if (useDetachedWorkbench.getState().current?.popup !== popup) return
    document.body.classList.remove('jl-detached')
    stop()
    window.removeEventListener('pagehide', ownerLeft)
    popup.removeEventListener('beforeunload', checkDraft)
    popup.removeEventListener('pagehide', finish)
    useDetachedWorkbench.setState({ current: null })
  }
  function checkDraft(event: BeforeUnloadEvent) {
    if (guard && !guard.flush()) {
      event.preventDefault()
      event.returnValue = ''
      window.setTimeout(() => popup?.dispatchEvent(new Event('ming:restore-placement')), 120)
    }
  }
  function ownerLeft() { closeDetachedWorkbench(true) }
  window.addEventListener('pagehide', ownerLeft)
  popup.addEventListener('beforeunload', checkDraft)
  popup.addEventListener('pagehide', finish)
  useDetachedWorkbench.setState({ current: { popup, scope, finish } })
  document.body.classList.add('jl-detached')
  // The desktop host reveals the first painted frame. Older hosts open immediately.
  if (!window.mingDesktop?.focusDetachedWorkbench) popup.focus()
  return true
}

export function closeDetachedWorkbench(leaving = false) {
  const current = useDetachedWorkbench.getState().current
  if (!current) return true
  const { popup, finish } = current
  if (!popup.closed && guard && !guard.flush()) {
    if (!leaving) { popup.focus(); return false }
    // The owning graph is departing. Keep the actual unsaved edit available
    // without letting stale controls operate on the next canvas.
    const text = guard.text()
    finish()
    const doc = popup.document, message = doc.createElement('p'), recovery = doc.createElement('textarea')
    message.textContent = '时间线草稿未能保存。请复制下方草稿后再关闭此窗口。'
    recovery.readOnly = true
    recovery.value = text
    recovery.style.cssText = 'width:95%;height:65vh'
    doc.body.replaceChildren(message, recovery)
    return false
  }
  finish()
  if (!popup.closed) popup.close()
  return true
}
