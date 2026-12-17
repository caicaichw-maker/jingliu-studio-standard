import React from 'react'

/** Follow rendered content, including portal replies and incremental text reveal. */
export function useChatAutoScroll(enabled: boolean, scopeKey: string, submittedMessageKey = '') {
  const [viewport, viewportRef] = React.useState<HTMLDivElement | null>(null)
  const [content, contentRef] = React.useState<HTMLDivElement | null>(null)
  const follow = React.useRef(true)
  const pointerScrolling = React.useRef(false)
  const lastTop = React.useRef(0)
  const frame = React.useRef<number | null>(null)

  const scheduleFollow = React.useCallback(() => {
    if (!enabled || !viewport || frame.current !== null) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null
      if (!follow.current) return
      viewport.scrollTop = viewport.scrollHeight
      lastTop.current = viewport.scrollTop
    })
  }, [enabled, viewport])

  React.useLayoutEffect(() => {
    follow.current = true
    scheduleFollow()
  }, [scopeKey, submittedMessageKey, scheduleFollow])

  React.useLayoutEffect(() => {
    if (!enabled || !viewport || !content) return
    lastTop.current = viewport.scrollTop
    const nearBottom = () => viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight
      <= Math.min(160, Math.max(72, Math.round(viewport.clientHeight * 0.18)))
    const onScroll = () => {
      // Browser clamping/anchoring when the composer shrinks is not user navigation.
      // Only actual input may interrupt following a new reply.
      if (pointerScrolling.current && viewport.scrollTop < lastTop.current - 1) follow.current = false
      else if (nearBottom()) follow.current = true
      else if (pointerScrolling.current) follow.current = false
      lastTop.current = viewport.scrollTop
      if (follow.current) scheduleFollow()
    }
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY < 0) follow.current = false
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (['ArrowUp', 'PageUp', 'Home'].includes(event.key)) follow.current = false
    }
    const onPointerDown = () => { pointerScrolling.current = true }
    const onPointerUp = () => { pointerScrolling.current = false }
    // Mantine's scrollbar is a sibling of the viewport; observe their common root.
    const root = viewport.parentElement ?? viewport
    root.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    viewport.addEventListener('scroll', onScroll, { passive: true })
    viewport.addEventListener('wheel', onWheel, { passive: true })
    viewport.addEventListener('keydown', onKeyDown)
    const observer = new ResizeObserver(scheduleFollow)
    observer.observe(content)
    observer.observe(viewport)
    scheduleFollow()
    return () => {
      observer.disconnect()
      pointerScrolling.current = false
      root.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      viewport.removeEventListener('scroll', onScroll)
      viewport.removeEventListener('wheel', onWheel)
      viewport.removeEventListener('keydown', onKeyDown)
      if (frame.current !== null) window.cancelAnimationFrame(frame.current)
      frame.current = null
    }
  }, [content, enabled, scheduleFollow, viewport])

  return { viewportRef, contentRef }
}
