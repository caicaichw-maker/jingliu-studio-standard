import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

type Dimension = 'left' | 'right' | 'timeline'
type Sizes = Record<Dimension, number>
const defaults: Record<string, Sizes> = {
  normal: { left: 252, right: 420, timeline: 172 },
  wide: { left: 276, right: 456, timeline: 184 },
}

export function useTimelineLayout(collapsed: boolean, shotsCollapsed: boolean, showingBrowser = false) {
  const ref = useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = useState({ width: 1440, height: 720 })
  const [preferences, setPreferences] = useState<Partial<Record<string, Sizes>>>(() => {
    try { return JSON.parse(localStorage.getItem('ming.workbench.layout.v1') || '{}') || {} }
    catch { return {} }
  })
  const [error, setError] = useState('')
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    const measure = () => setBounds({ width: root.clientWidth, height: root.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [])
  const mode = bounds.width >= 1800 ? 'wide' : 'normal'
  const preferred = preferences[mode] || defaults[mode]
  const limit = (value: number, low: number, high: number) => Math.round(Math.max(low, Math.min(high, Number.isFinite(value) ? value : low)))
  const centerReserve = showingBrowser ? 950 : 360
  const compactBrowser = showingBrowser && bounds.width < (collapsed ? 68 : 210) + 320 + centerReserve
  const compactShots = shotsCollapsed || compactBrowser
  const maxLeft = Math.min(350, bounds.width * 0.26, bounds.width - (compactShots ? 48 : 320) - centerReserve)
  const left = collapsed ? 68 : limit(preferred.left, 210, maxLeft)
  const maxRight = Math.max(320, bounds.width - left - centerReserve)
  const right = compactShots ? 48 : limit(preferred.right, 320, maxRight)
  const timeline = limit(preferred.timeline, 152, bounds.height - 225)
  const sizes = { left, right, timeline }

  function change(name: Dimension, value: number, save: boolean) {
    const bounded = name === 'left' ? limit(value, 210, maxLeft)
      : name === 'right' ? limit(value, 320, maxRight)
      : limit(value, 152, bounds.height - 225)
    const next = { ...preferences, [mode]: { ...preferred, [name]: bounded } }
    setPreferences(next)
    if (save) {
      try { localStorage.setItem('ming.workbench.layout.v1', JSON.stringify(next)); setError('') }
      catch (failure) { setError('布局调整未保存：' + String(failure)) }
    }
  }

  function resize(name: Dimension, event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const el = event.currentTarget
    const origin = name === 'timeline' ? event.clientY : event.clientX
    const valueAt = (e: globalThis.PointerEvent) =>
      sizes[name] + (name === 'left' ? e.clientX - origin : origin - (name === 'right' ? e.clientX : e.clientY))
    const move = (e: globalThis.PointerEvent) => change(name, valueAt(e), false)
    const finish = (e: globalThis.PointerEvent) => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', finish)
      el.removeEventListener('pointercancel', finish)
      change(name, valueAt(e), true)
    }
    el.setPointerCapture(event.pointerId)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', finish)
    el.addEventListener('pointercancel', finish)
  }

  function resizeWithKeys(name: Dimension, event: KeyboardEvent<HTMLDivElement>) {
    const keys = name === 'timeline' ? ['ArrowDown', 'ArrowUp'] : name === 'left' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    change(name, sizes[name] + (event.key === keys[0] ? -12 : 12), true)
  }

  return { ref, mode, sizes, compactBrowser, compactShots, error, resize, resizeWithKeys }
}
