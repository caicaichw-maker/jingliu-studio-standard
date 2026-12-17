import React from 'react'

/** Mount motion only for a running edge whose path is visible in the active canvas. */
export function EdgeSignals({ path, running }: { path: string; running: boolean }): JSX.Element | null {
  const probe = React.useRef<SVGPathElement>(null)
  const [visible, setVisible] = React.useState(false)
  React.useEffect(() => {
    const element = probe.current
    if (!running || !element) { setVisible(false); return }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let intersects = false
    const sync = (): void => setVisible(intersects && !document.hidden && !media.matches)
    const observer = new IntersectionObserver(entries => {
      intersects = entries[0]?.isIntersecting ?? false
      sync()
    }, { root: element.closest('.react-flow') })
    observer.observe(element)
    document.addEventListener('visibilitychange', sync)
    media.addEventListener('change', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      media.removeEventListener('change', sync)
    }
  }, [running])
  if (!running) return null
  return <g className="tc-edge-signals" aria-hidden="true" pointerEvents="none">
    <path ref={probe} d={path} fill="none" stroke="none"/>
    {visible && <>
      <circle className="tc-edge-signal" r="2.5"><animateMotion className="tc-edge-signal__motion" path={path} dur="3.8s" repeatCount="indefinite"/></circle>
      <circle className="tc-edge-signal tc-edge-signal--trailing" r="1.8"><animateMotion className="tc-edge-signal__motion" path={path} dur="3.8s" begin="-1.9s" repeatCount="indefinite"/></circle>
    </>}
  </g>
}
