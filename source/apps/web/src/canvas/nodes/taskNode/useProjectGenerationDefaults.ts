import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { UserGenerationPrefsDto } from '../../../api/server'
import { useRFStore } from '../../store'
import type { GenerationPreferenceSetting } from './components/GenerationPreferenceSwitch'
import { generationDefaultPatch, projectDefaultNodePatch, projectDefaultsKey, type ProjectGenerationDefaults } from './projectGenerationDefaults'

const event = 'mingstudio-project-generation-defaults'
function subscribe(listener: () => void) { window.addEventListener(event,listener); window.addEventListener('storage',listener); return () => {window.removeEventListener(event,listener);window.removeEventListener('storage',listener)} }
export function useProjectGenerationDefaults(nodeId: string, kind: 'image'|'video', owner: string, project: string, enabled: boolean, selection: UserGenerationPrefsDto | null): {setting: GenerationPreferenceSetting; markEdited: () => void} {
  const key = projectDefaultsKey(owner,project)
  const read = useCallback(() => { try { return localStorage.getItem(key) || '{}' } catch { return '{}' } },[key])
  const snapshot = useSyncExternalStore(subscribe,read,()=>'{}')
  const [error,setError] = useState<string|null>(null), [epoch,setEpoch] = useState(0)
  const latest = useRef(selection); latest.current = selection
  const selectionKey = JSON.stringify(selection)
  const save = useCallback((prefs: UserGenerationPrefsDto) => {
    try {
      if (!owner || !project) throw new Error('未读取到当前项目，默认参数没有保存')
      const defaults = JSON.parse(read()) as ProjectGenerationDefaults
      defaults[kind] = {sourceNodeId:nodeId,patch:generationDefaultPatch(kind,prefs)}
      localStorage.setItem(key,JSON.stringify(defaults)); window.dispatchEvent(new Event(event));setError(null)
    } catch (cause: unknown) { setError(cause instanceof Error?cause.message:String(cause)) }
  },[key,kind,nodeId,owner,project,read])
  useEffect(() => {
    if (!enabled) return
    try {
      const defaults = JSON.parse(snapshot) as ProjectGenerationDefaults
      const patches = new Map<string,Record<string,unknown>>()
      for (const node of useRFStore.getState().nodes) {
        const patch = projectDefaultNodePatch(node.data,defaults)
        if (patch) patches.set(node.id,patch)
      }
      if (patches.size) useRFStore.getState().updateNodesDataAtomically(patches)
    } catch (cause:unknown) {setError(`项目默认参数读取失败：${cause instanceof Error?cause.message:String(cause)}`)}
  },[enabled,snapshot,nodeId])
  useEffect(() => {
    if (!enabled || !epoch || !selection) return
    const timer = window.setTimeout(() => {
      try {
        const current = (JSON.parse(read()) as ProjectGenerationDefaults)[kind]
        if ((!current || current.sourceNodeId === nodeId) && latest.current) save(latest.current)
      } catch(cause:unknown) {setError(String(cause))}
    },250)
    return ()=>window.clearTimeout(timer)
  },[enabled,epoch,selectionKey,kind,nodeId,read,save])
  const markEdited = useCallback(() => {
    if (!enabled) return
    useRFStore.getState().updateNodeData(nodeId,{productionSettingsManual:true})
    setEpoch(value=>value+1)
  },[enabled,nodeId])
  let checked = false
  try { checked = (JSON.parse(snapshot) as ProjectGenerationDefaults)[kind]?.sourceNodeId === nodeId } catch { /* surfaced by effect */ }
  return {markEdited,setting:{checked,saving:false,error,label:'设为项目默认',description:'首次选择自动记忆；其他未单独设置的新制作节点沿用模型、比例和分辨率，分镜时长保持各自设置。',onChange:next=>{
    if (!enabled) return
    if (next) { if (!latest.current) {setError('请先完成有效的模型与规格选择');return};markEdited();save(latest.current) }
    else try {const defaults=JSON.parse(read()) as ProjectGenerationDefaults;delete defaults[kind];localStorage.setItem(key,JSON.stringify(defaults));window.dispatchEvent(new Event(event))} catch(cause:unknown){setError(String(cause))}
  }}}
}
