import { API_BASE } from '../../api/server'
import type { H3WorkflowConfig, H3WorkflowPreset } from '../../../../../packages/local-models/src/h3-workflow-config.mjs'

export type VideoRelayConfig = {
  referenceTransport?: 'auto' | 'multipart' | 'json-base64' | 'upload-url'
  imageUploadUrl?: string
  imageField?: 'auto' | 'images' | 'reference_images' | 'input_reference'
  seedanceAtRefs?: boolean
}

export type ModelConnection = {
  id: string
  name: string
  provider: 'openai-compatible' | 'deepseek' | 'autodl'
  baseUrl: string
  model: string
  kind: 'text' | 'image' | 'video' | 'audio'
  protocol: 'chat' | 'responses' | 'images' | 'videos' | 'volcengine-ark' | 'minimax-video' | 'speech' | 'autodl-comfyui'
  meta?: Record<string, unknown> & {
    h3Workflow?: H3WorkflowConfig
    videoModels?: string[]
    videoRelay?: VideoRelayConfig
  }
  timeoutMs: number
  enabled: boolean
  hasKey: boolean
  requestModelKey: string
}

export type ModelConnectionDraft = Omit<ModelConnection, 'hasKey' | 'requestModelKey' | 'id'> & { id?: string; apiKey?: string }

async function request<T>(endpoint: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}/local-models${endpoint}`, {
    ...init, credentials: 'include', headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!response.ok) {
    const body: unknown = await response.json()
    const message = body && typeof body === 'object' && 'message' in body ? String(body.message) : body && typeof body === 'object' && 'error' in body ? String(body.error) : `请求失败（${response.status}）`
    throw new Error(message)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const modelConnectionsApi = {
  workflows: () => request<H3WorkflowPreset[]>('/workflows'),
  list: () => request<ModelConnection[]>(''),
  save: (draft: ModelConnectionDraft) => request<ModelConnection>('', { method: 'POST', body: JSON.stringify(draft) }),
  remove: (id: string) => request<void>(`/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  models: (draft: Pick<ModelConnectionDraft, 'id' | 'provider' | 'baseUrl' | 'apiKey' | 'timeoutMs'>) => request<string[]>('/models', { method: 'POST', body: JSON.stringify(draft) }),
}
