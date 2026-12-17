import React from 'react'
import { Select, ActionIcon, Group, Alert } from '@mantine/core'
import { IconRefresh } from '@tabler/icons-react'
import { create } from 'zustand'
import { z } from 'zod'
import { API_BASE } from '../../api/server'
import { useUIStore } from '../uiStore'
import { AuthorVersionSchema, AUTHOR_CONTRACTS, type AuthorStage, type AuthorSelections, type AuthorVersion } from '../../../../../packages/schemas/author-version'

const labels: Record<AuthorStage, string> = { novel_script: '小说转剧本指令', production_assets: '资产制作指令', production_shots: '剧本转分镜指令', production_document: '制作 JSON 指令', replica_analysis: '原片拆解指令', video_replica: '复刻 JSON 指令' }
const useVersions = create<{ versions: AuthorVersion[]; selections: Record<string, AuthorSelections> }>(() => ({ versions: [], selections: {} }))
let pending: Promise<AuthorVersion[]> | null = null
export async function loadAuthorVersions(): Promise<AuthorVersion[]> {
  if (pending) return pending
  const work = (async () => { const response = await fetch(`${API_BASE}/creative-guides/author-versions`, { credentials: 'include' }); if (!response.ok) throw new Error('无法读取指令版本目录，请检查本机 Agent 服务'); const { versions } = z.object({ versions: z.array(AuthorVersionSchema) }).parse(await response.json()); useVersions.setState({ versions }); return versions })()
  pending = work
  try { return await work } finally { pending = null }
}
export async function selectedAuthorVersions(stages: AuthorStage[]): Promise<AuthorSelections> {
  const versions = await loadAuthorVersions(), scope = useUIStore.getState().currentProject?.id || '', selected = useVersions.getState().selections[scope] || {}, output: AuthorSelections = {}
  for (const stage of stages) { const matches = versions.filter(version => version.stage === stage && version.contract === AUTHOR_CONTRACTS[stage] && (selected[stage] ? version.id === selected[stage] : version.default)); if (matches.length !== 1) throw new Error(`${labels[stage]}版本不可用，请明确选择后再开始`); output[stage] = matches[0].id }
  return output
}
export function AuthorVersionFields({ stages, disabled = false }: { stages: AuthorStage[]; disabled?: boolean }): JSX.Element {
  const scope = useUIStore(state => state.currentProject?.id || ''), versions = useVersions(state => state.versions), choices = useVersions(state => state.selections[scope])
  const [error, setError] = React.useState(''), [loading, setLoading] = React.useState(true)
  const refresh = React.useCallback(async () => { setLoading(true); try { await loadAuthorVersions(); setError('') } catch (cause: unknown) { setError(cause instanceof Error ? cause.message : String(cause)) } finally { setLoading(false) } }, [])
  React.useEffect(() => { void refresh() }, [refresh])
  return <div className="author-version-fields">
    {stages.map(stage => { const options = versions.filter(version => version.stage === stage && version.contract === AUTHOR_CONTRACTS[stage]), defaults = options.filter(version => version.default); return <Group className="author-version-row" key={stage} gap={6} align="end" wrap="nowrap"><Select className="author-version-select" style={{ flex: 1 }} label={labels[stage]} placeholder={loading ? '正在读取版本…' : '选择版本'} value={choices?.[stage] || (defaults.length === 1 ? defaults[0].id : null)} data={options.map(version => ({ value: version.id, label: version.label }))} disabled={disabled || loading} allowDeselect={false} comboboxProps={{ withinPortal: true, zIndex: 10070 }} onChange={value => { if (value) useVersions.setState(state => ({ selections: { ...state.selections, [scope]: { ...state.selections[scope], [stage]: value } } })) }}/><ActionIcon className="author-version-refresh" aria-label={`刷新${labels[stage]}版本`} variant="subtle" disabled={loading || disabled} onClick={() => { void refresh() }}><IconRefresh className="author-version-refresh-icon" size={15}/></ActionIcon></Group> })}
    {error && <Alert className="author-version-error" color="red" role="alert">{error}</Alert>}
  </div>
}
