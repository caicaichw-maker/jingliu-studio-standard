import type { EpisodeScriptWorkspaceState } from './studioEpisodeStorage'
import type { PromptRow } from './ScriptMcpInbox'

export function applyShotPrompts(state: EpisodeScriptWorkspaceState, rows: PromptRow[]): EpisodeScriptWorkspaceState {
  const patches = new Map<string, string>()
  const ids = new Set(state.shots.map(s => s.id))
  if (!rows.length || ids.size !== state.shots.length) throw Error('分镜编号重复或未选择分镜')
  for (const { index, prompt } of rows) {
    const shot = state.shots[index - 1]
    if (!shot?.id || patches.has(shot.id) || !prompt.trim()) throw Error('来稿与本集分镜不匹配')
    patches.set(shot.id, prompt)
  }
  let rawJson = state.rawJson
  if (rawJson.trim()) {
    const doc: { shots?: { id: string; prompt: string }[] } = JSON.parse(rawJson)
    if (!Array.isArray(doc.shots) || doc.shots.length !== ids.size ||
        doc.shots.some(s => !ids.delete(s.id))) throw Error('导出稿与分镜不匹配，请先核对 JSON')
    for (const shot of doc.shots) shot.prompt = patches.get(shot.id) ?? shot.prompt
    rawJson = JSON.stringify(doc, null, 2)
  }
  return { ...state, rawJson, syncedToWorkbench: false,
    shots: state.shots.map(s => patches.has(s.id) ? { ...s, prompt: patches.get(s.id)! } : s) }
}
