import React from 'react'
import {
  deleteUserContextAsset, getUserContextAssetContent, listPublicAgentSkills,
  listUserContextAssets, updateUserContextAsset, uploadUserContextAsset,
  type AgentSkillDto, type UserContextAssetDto,
} from '../../api/server'
import { useAuth } from '../../auth/store'
import { isSkillPickerVisible } from '../../../../../packages/schemas/skill-picker-policy'
import type { SkillAuthoringPurpose } from '../../../../../packages/schemas/skill-authoring'

type SkillLibrarySnapshot = { official: AgentSkillDto[]; personal: UserContextAssetDto[] }
const requests = new Map<string, Promise<SkillLibrarySnapshot>>()
function loadSnapshot(scope: string | null): Promise<SkillLibrarySnapshot> {
  const key = scope || 'anonymous'
  const pending = requests.get(key)
  if (pending) return pending
  const request = Promise.all([listPublicAgentSkills(), listUserContextAssets()])
    .then(([official, personal]) => ({ official, personal }))
    .finally(() => { if (requests.get(key) === request) requests.delete(key) })
  requests.set(key, request)
  return request
}
function message(error: unknown): string { return error instanceof Error ? error.message : String(error) }
export type SkillAssetDraft = { fileName: string; content: string; name: string; description: string; logoUrl: string; overwrite: boolean; authoringPurpose: SkillAuthoringPurpose }
export type SkillLibraryData = {
  officialSkills: AgentSkillDto[]; personalSkills: UserContextAssetDto[];
  loading: boolean; uploading: boolean; updatingPersonalId: string; error: string;
  load: () => Promise<void>;
  uploadPersonalSkill: (input: SkillAssetDraft) => Promise<UserContextAssetDto | null>;
  loadPersonalSkillContent: (assetId: string) => Promise<string | null>;
  updatePersonalSkill: (skill: UserContextAssetDto, input: SkillAssetDraft) => Promise<UserContextAssetDto | null>;
  deletePersonalSkill: (skill: UserContextAssetDto) => Promise<boolean>;
}
export function useSkillLibraryData(): SkillLibraryData {
  const auth = useAuth()
  const [officialSkills, setOfficialSkills] = React.useState<AgentSkillDto[]>([])
  const [personalSkills, setPersonalSkills] = React.useState<UserContextAssetDto[]>([])
  const [loading, setLoading] = React.useState(false)
  const [uploading, setUploading] = React.useState(false)
  const [updatingPersonalId, setUpdatingPersonalId] = React.useState('')
  const [error, setError] = React.useState('')
  const load = React.useCallback(async (): Promise<void> => {
    setLoading(true); setError('')
    try {
      const snapshot = await loadSnapshot(auth.token)
      setOfficialSkills(snapshot.official.filter(skill => skill.enabled !== false && skill.visible !== false && isSkillPickerVisible(skill.key)).sort((a,b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER) || (a.name || a.key).localeCompare(b.name || b.key, 'zh-CN')))
      setPersonalSkills(snapshot.personal)
    } catch (cause: unknown) { setOfficialSkills([]); setPersonalSkills([]); setError(message(cause)) }
    finally { setLoading(false) }
  }, [auth.token])
  const uploadPersonalSkill = React.useCallback(async (input: SkillAssetDraft): Promise<UserContextAssetDto | null> => {
    setUploading(true); setError('')
    try { const skill = await uploadUserContextAsset(input); setPersonalSkills(current => [skill, ...current.filter(item => item.id !== skill.id)]); return skill }
    catch (cause: unknown) { setError(message(cause)); return null }
    finally { setUploading(false) }
  }, [])
  const loadPersonalSkillContent = React.useCallback(async (id: string): Promise<string | null> => {
    setError('')
    try { return (await getUserContextAssetContent(id)).content }
    catch (cause: unknown) { setError(message(cause)); return null }
  }, [])
  const updatePersonalSkill = React.useCallback(async (skill: UserContextAssetDto, input: SkillAssetDraft): Promise<UserContextAssetDto | null> => {
    setUpdatingPersonalId(skill.id); setError('')
    try {
      const updated = await updateUserContextAsset({ assetId: skill.id, name: input.name, description: input.description || null, logoUrl: input.logoUrl, content: input.content, authoringPurpose: input.authoringPurpose })
      setPersonalSkills(current => current.map(item => item.id === updated.id ? updated : item)); return updated
    } catch (cause: unknown) { setError(message(cause)); return null }
    finally { setUpdatingPersonalId('') }
  }, [])
  const deletePersonalSkill = React.useCallback(async (skill: UserContextAssetDto): Promise<boolean> => {
    setUpdatingPersonalId(skill.id); setError('')
    try { await deleteUserContextAsset(skill.id); setPersonalSkills(current => current.filter(item => item.id !== skill.id)); return true }
    catch (cause: unknown) { setError(message(cause)); return false }
    finally { setUpdatingPersonalId('') }
  }, [])
  return { officialSkills, personalSkills, loading, uploading, updatingPersonalId, error, load, uploadPersonalSkill, loadPersonalSkillContent, updatePersonalSkill, deletePersonalSkill }
}
