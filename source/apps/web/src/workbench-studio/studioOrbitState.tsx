import React from 'react'

export type OrbitTask = { id: string; label: string; kind: 'script' | 'image' | 'video'; queued?: boolean; stage?: string; progress?: number | null; run?: string; shot?: string; chatWaiting?: boolean }
export const OrbitReport = React.createContext<((tasks: OrbitTask[]) => void) | null>(null)

// Each mounted studio stage publishes only changes to its actual task list.
export function useOrbitReport(tasks: OrbitTask[]) {
  const publish = React.useContext(OrbitReport)
  const signature = publish ? JSON.stringify(tasks) : ''
  const latest = React.useRef(tasks)
  latest.current = tasks
  React.useEffect(() => { publish?.(latest.current) }, [signature, publish])
  React.useEffect(() => () => publish?.([]), [publish])
}

const hints = { top: '顶栏', follow: '随星核', hover: '悬停' }
const cursors = { task: '按任务', all: '全展示', off: '关闭' }
const motions = { full: '始终开启', system: '跟随系统' }
export type OrbitPrefs = { motion?: keyof typeof motions; hint: keyof typeof hints; cursor: keyof typeof cursors }
const key = 'jls_orbit_display_v1'
export function readOrbitPrefs(): OrbitPrefs {
  const defaults: OrbitPrefs = { hint: 'top', cursor: 'task' }
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return defaults
    const data = JSON.parse(raw) as OrbitPrefs
    if (Object.keys(hints).includes(data.hint) && Object.keys(cursors).includes(data.cursor)
      && (data.motion === undefined || Object.keys(motions).includes(data.motion))) return data
    console.warn('镜流星核显示设置无效')
  } catch (error) { console.warn('无法读取镜流星核设置', error) }
  return defaults
}
export function useOrbitPreferences() {
  const [prefs, set] = React.useState(readOrbitPrefs)
  const [warning, warn] = React.useState(false)
  function change(value: OrbitPrefs) {
    set(value)
    try { localStorage.setItem(key, JSON.stringify(value)); warn(false) }
    catch (error) { warn(true); console.warn('无法保存星核设置', error) }
  }
  function row<T extends string>(title: string, options: Record<T, string>, current: T, pick: (key: T) => void) {
    return <div style={{ padding: '4px 8px 6px', display: 'grid', gap: 6 }}>
      <span className="jls-text-xs jls-muted" style={{fontWeight: 600}}>{title}</span>
      <div className="jls-seg-track" role="group" aria-label={title} style={{width:'100%'}}>
        {(Object.keys(options) as T[]).map(id => <button type="button" className="jls-seg-tab" key={id}
          data-active={current === id} aria-pressed={current === id}
          style={{flex:1,height:26,padding:'0 5px',whiteSpace:'nowrap',fontSize:'var(--jls-fs-xs)'}}
          onClick={() => pick(id)}>{options[id]}</button>)}
      </div>
    </div>
  }
  const settings = <>
    <div className="jls-pop-divider" />
    {row('生成动效', motions, prefs.motion ?? 'full', motion => change({...prefs, motion}))}
    {row('任务提示', hints, prefs.hint, hint => change({...prefs, hint}))}
    {row('任务光标', cursors, prefs.cursor, cursor => change({...prefs, cursor}))}
    {warning && <small role="alert">设置未能保存，仅本次生效</small>}
  </>
  return { prefs, settings }
}

export function orbitSummary(tasks: OrbitTask[]) {
  const active = tasks.filter(t => !t.queued)
  const group = active.length ? active : tasks
  if (!group.length) return ''
  const label = group.every(t => t.label === group[0].label) ? group[0].label : '处理中'
  const waiting = tasks.length - active.length
  return label + (group.length > 1 ? ' × ' + group.length : '') +
    (waiting && active.length ? ' · 排队 ' + waiting : '')
}
