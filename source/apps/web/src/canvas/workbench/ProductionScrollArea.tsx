import React, { useCallback, useLayoutEffect, useRef } from 'react'
import './productionScroll.css'

/** Edge hints describe actual overflow and disappear when the end is reached. */
export function useProductionScrollEdges<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const measure = useCallback(() => {
    const element = ref.current
    if (!element) return
    element.dataset.scrollAbove = String(element.scrollTop > 2)
    element.dataset.scrollBelow = String(element.scrollHeight - element.clientHeight - element.scrollTop > 2)
  }, [])
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(measure)
    element.addEventListener('toggle', measure, true)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    if (element.lastElementChild && element.lastElementChild !== element.firstElementChild) observer.observe(element.lastElementChild)
    return () => { observer.disconnect(); element.removeEventListener('toggle', measure, true) }
  }, [measure])
  useLayoutEffect(measure)
  return { ref, measure }
}

export function ProductionScrollArea({ className, children }: { className: string; children: React.ReactNode }): JSX.Element {
  const { ref, measure } = useProductionScrollEdges<HTMLDivElement>()
  return <div ref={ref} className={`${className} production-soft-scroll`} onScroll={measure} onLoadCapture={measure}>{children}</div>
}
