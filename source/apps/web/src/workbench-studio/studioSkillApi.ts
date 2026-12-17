import { API_BASE } from '../api/server'

export type StudioSkillShellType = 'msx-storyboard' | 'screenplay'

export type WorkbenchSkillCatalogItem = {
  id: string
  key: string
  name: string
  description: string
  badge: string
  shellType: StudioSkillShellType
  builtin: boolean
  source: 'local' | 'cloud' | 'builtin'
  updatedAt: string | null
}

export type SkillStudioStatus = {
  enabled: boolean
  protectedMode: boolean
  defaultPublishUrl: string
  hasEnvPublishToken: boolean
}

export type EditableSkillSummary = WorkbenchSkillCatalogItem & {
  totalPromptChars: number
  maxPromptChars: number
  fileKeys: string[]
}

export type EditableSkillDetail = EditableSkillSummary & {
  files: Record<string, string>
  lockedProtocol: {
    shellLabel: string
    fixedSummary: string
    compactAuthorJson: string
    chatExecutionJson: string
    schemaLocked: boolean
  }
}

export type SkillPublishReceipt = {
  ok: true
  id: string
  name: string
  shellType: StudioSkillShellType
  skillHash: string
  promptChars: number
  updatedAt: string
}

async function studioRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  })
  if (res.status === 204) return undefined as T
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    const msg =
      typeof data.message === 'string' && data.message.trim()
        ? data.message
        : typeof data.error === 'string' && data.error.trim()
          ? data.error
          : `请求失败（HTTP ${res.status}）`
    throw new Error(msg)
  }
  return data as T
}

export async function fetchWorkbenchSkillCatalog(): Promise<WorkbenchSkillCatalogItem[]> {
  const data = await studioRequest<{ skills?: WorkbenchSkillCatalogItem[] }>('/workbench-skills/catalog')
  return Array.isArray(data.skills) ? data.skills : []
}

export async function fetchSkillStudioStatus(): Promise<SkillStudioStatus> {
  return studioRequest<SkillStudioStatus>('/skill-studio/status')
}

export async function listStudioEditableSkills(): Promise<EditableSkillSummary[]> {
  const data = await studioRequest<{ skills?: EditableSkillSummary[] }>('/skill-studio/skills')
  return Array.isArray(data.skills) ? data.skills : []
}

export async function getStudioEditableSkill(skillKey: string): Promise<EditableSkillDetail> {
  return studioRequest<EditableSkillDetail>(`/skill-studio/skills/${encodeURIComponent(skillKey)}`)
}

export async function createStudioSkill(input: {
  slug: string
  name: string
  description?: string
  badge?: string
  shellType: StudioSkillShellType
  cloneFromKey?: string
}): Promise<EditableSkillDetail> {
  return studioRequest<EditableSkillDetail>('/skill-studio/skills', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function updateStudioSkill(
  skillKey: string,
  input: {
    name?: string
    description?: string
    badge?: string
    files: Record<string, string>
  },
): Promise<EditableSkillDetail> {
  return studioRequest<EditableSkillDetail>(`/skill-studio/skills/${encodeURIComponent(skillKey)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export async function deleteStudioSkill(skillKey: string): Promise<void> {
  await studioRequest<void>(`/skill-studio/skills/${encodeURIComponent(skillKey)}`, {
    method: 'DELETE',
  })
}

export async function publishStudioSkillToCloud(
  skillKey: string,
  input: { serverUrl?: string; adminToken?: string },
): Promise<SkillPublishReceipt> {
  return studioRequest<SkillPublishReceipt>(`/skill-studio/skills/${encodeURIComponent(skillKey)}/publish`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}
