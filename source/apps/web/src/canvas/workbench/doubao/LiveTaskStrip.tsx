import React, { useLayoutEffect, useRef } from 'react'

export function TaskBubbles() {
  return <span className="dw-task-bubbles" aria-hidden="true"><i/><i/><i/></span>
}

export function TaskWarning() {
  return <svg className="dw-live-mascot-icon" width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
    <circle cx="9" cy="9" r="8.4" fill="currentColor"/>
    <path d="M9 4.7V9.6" stroke="#ffce69" strokeWidth="2.1" strokeLinecap="round"/>
    <circle cx="9" cy="13" r="1.15" fill="#ffce69"/>
  </svg>
}

type Position = { left: number; error: boolean; motion?: Animation }

/** Keep the existing buttons (and their bubble clocks) alive during polling. */
export function LiveTaskStrip({ children }: { children: React.ReactNode }) {
  const strip = useRef<HTMLDivElement>(null)
  const previous = useRef(new Map<HTMLElement, Position>())
  const selected = useRef<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const row = strip.current
    if (!row) return
    function wheel(event: WheelEvent) {
      if (!row || event.ctrlKey || event.shiftKey || event.deltaX || row.scrollWidth <= row.clientWidth) return
      const before = row.scrollLeft
      row.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : 1)
      if (row.scrollLeft !== before) event.preventDefault()
    }
    row.addEventListener('wheel', wheel, { passive: false })
    return () => row.removeEventListener('wheel', wheel)
  }, [])

  useLayoutEffect(() => {
    const row = strip.current
    if (!row) return
    const tabs = Array.from(row.querySelectorAll<HTMLElement>('.dw-live-tab'))
    const active = tabs.find(tab => tab.getAttribute('aria-pressed') === 'true') ?? null
    const old = previous.current
    const prior = Array.from(old.keys())
    const alert = tabs.find(tab => tab.dataset.state === 'error' && !old.get(tab)?.error)
    const changed = tabs.length !== prior.length || tabs.some((tab, i) =>
      tab !== prior[i] || old.get(tab)?.error !== (tab.dataset.state === 'error'))
    if (!changed && active === selected.current) return
    const target = active !== selected.current && active ? active : alert ?? tabs.find(tab => !old.has(tab))
    selected.current = active
    const overflow = row.scrollWidth > row.clientWidth
    if (overflow && target) target.scrollIntoView?.({ block:'nearest', inline:'nearest' })
    const next = new Map<HTMLElement, Position>()
    for (const tab of tabs) next.set(tab, { left:tab.offsetLeft, error:tab.dataset.state === 'error' })
    previous.current = next
    const reduce = row.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    for (const [tab, pos] of next) {
      const last = old.get(tab)
      last?.motion?.cancel()
      if (!changed || reduce || overflow || !tab.animate || !row.clientWidth) continue
      const dx = last ? last.left - pos.left : 10
      if (!dx && last) continue
      pos.motion = tab.animate([
        { transform:last ? 'translateX(' + dx + 'px)' : 'translateX(10px) scale(.92)', opacity:last ? 1 : 0 },
        { transform:'none', opacity:1 },
      ], { duration:last ? 330 : 255, easing:'cubic-bezier(.2,.85,.24,1)' })
    }
  })

  return <div className="dw-live-tabs" ref={strip} aria-label="正在执行的分镜任务">{children}</div>
}
