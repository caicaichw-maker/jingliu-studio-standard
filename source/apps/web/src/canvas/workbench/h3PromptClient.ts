import { create } from 'zustand'
import { API_BASE } from '../../api/server'
import { useRFStore } from '../store'
import { useUIStore } from '../../ui/uiStore'
import { collectH3PromptInputs, h3StyleImages, h3PromptInputKey, h3PromptVersionMatchesInput } from './h3PromptInputs'
import { requireWorkbenchScope, assertWorkbenchScope } from './workbenchScope'
import { persistCodexCanvasBeforeDispatch } from '../../ui/chat/codex/codexCanvasPersistence'
import { loadSelectedChatModel, readStoredChatModelValue } from '../../ui/chat/chatModelSelection'
import { H3PromptResponseSchema, H3PromptVersionSchema, type H3PromptVersion } from '../../../../../packages/schemas/h3-prompt'
import { resolveH3WorkflowConfig, h3ResolutionValue, type H3WorkflowConfig } from '../../../../../packages/local-models/src/h3-workflow-config.mjs'
import type { ModelConnection } from '../../ui/local-models/modelConnectionsApi'

export const useH3PromptWork = create<{ busy: Record<string, boolean>; errors: Record<string, string>; notices: Record<string, string> }>(() => ({ busy: {}, errors: {}, notices: {} }))
const activeRequests = new Map<string, AbortController>()
function inputs(nodeId: string) {
  const state = useRFStore.getState(), node = state.nodes.find(entry => entry.id === nodeId)
  if (!node) throw new Error('视频节点不存在')
  return collectH3PromptInputs(state.nodes, state.edges, nodeId, h3StyleImages(node))
}
export function h3PromptVersions(data: Record<string, unknown>): H3PromptVersion[] {
  return Array.isArray(data.h3PromptVersions) ? data.h3PromptVersions.flatMap(value => { const parsed = H3PromptVersionSchema.safeParse(value); return parsed.success ? [parsed.data] : [] }) : []
}
export function setH3PromptCandidate(nodeId: string, candidateId: string | null): void {
  requireWorkbenchScope()
  const node = useRFStore.getState().nodes.find(entry => entry.id === nodeId)
  if (!node) throw new Error('视频节点不存在')
  if (candidateId !== null && !h3PromptVersions(node.data).some(version => version.id === candidateId)) throw new Error('该候选稿不存在')
  useRFStore.getState().updateNodeData(nodeId, { h3PromptCandidateId: candidateId })
  useUIStore.getState().setDirty(true)
}
export async function requestH3PromptAdaptation(nodeId: string): Promise<void> {
  const scope = requireWorkbenchScope(), key = `${scope.provenance}:${nodeId}`
  const active = activeRequests.get(key)
  if (active) {
    activeRequests.delete(key)
    active.abort()
    useH3PromptWork.setState(state => ({ busy: { ...state.busy, [key]: false }, errors: { ...state.errors, [key]: '' }, notices: { ...state.notices, [key]: '已取消 H3 适配，原稿保留' } }))
    return
  }
  const controller = new AbortController(), { signal } = controller
  activeRequests.set(key, controller)
  useH3PromptWork.setState(state => ({ busy: { ...state.busy, [key]: true }, errors: { ...state.errors, [key]: '' }, notices: { ...state.notices, [key]: '' } }))
  try {
    const input = inputs(nodeId), inputKey = h3PromptInputKey(input)
    if (input.references.length < 1 || input.references.length > 9) throw new Error('请先准备 1–9 张实际参考图，再适配 H3')
    const node = useRFStore.getState().nodes.find(entry => entry.id === nodeId)!
    if (node.data.status === 'running' || node.data.status === 'queued') throw new Error('请等待当前视频任务结束后再适配提示词')
    const cached = h3PromptVersions(node.data).find(version => h3PromptVersionMatchesInput(input, version, node.data.h3PromptAppliedId))
    if (cached) { setH3PromptCandidate(nodeId, cached.id); return }
    const { request } = await loadSelectedChatModel(readStoredChatModelValue())
    signal.throwIfAborted()
    if (request.field !== 'modelKey') throw new Error('请先在miim选择已配置的推理模型，适配不会自动改用其他模型')
    assertWorkbenchScope(scope)
    await persistCodexCanvasBeforeDispatch({ flowId: scope.flowId, chapterId: scope.chapterId })
    signal.throwIfAborted()
    assertWorkbenchScope(scope)
    if (h3PromptInputKey(inputs(nodeId)) !== inputKey) throw new Error('保存期间原稿或参考图已变化，请重新点击适配')
    const response = await fetch(`${API_BASE}/creative-guides/video-prompt/h3`, { method: 'POST', credentials: 'include', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope: { projectId: scope.projectId, flowId: scope.chapterId || scope.flowId, ...(scope.chapterId ? { chapterId: scope.chapterId } : {}) }, request: { nodeId, modelKey: request.model, inputKey, ...input } }) })
    const body: unknown = await response.json()
    signal.throwIfAborted()
    if (!response.ok) throw new Error(body && typeof body === 'object' && 'message' in body ? String(body.message) : 'H3 适配失败；原稿保留，未自动重试')
    const result = H3PromptResponseSchema.parse(body)
    if (result.status === 'needs_input') throw new Error(result.issues.join('；'))
    assertWorkbenchScope(scope)
    const current = useRFStore.getState().nodes.find(entry => entry.id === nodeId)
    if (!current) throw new Error('原节点已移除，候选稿已缓存，没有创建替代节点')
    const versions = h3PromptVersions(current.data)
    useRFStore.getState().updateNodeData(nodeId, { h3PromptVersions: versions.some(version => version.id === result.version.id) ? versions : [...versions, result.version], h3PromptCandidateId: result.version.id })
    useUIStore.getState().setDirty(true)
  } catch (error: unknown) {
    if (!signal.aborted) useH3PromptWork.setState(state => ({ errors: { ...state.errors, [key]: error instanceof Error ? error.message : String(error) } }))
  } finally {
    if (activeRequests.get(key) === controller) {
      activeRequests.delete(key)
      useH3PromptWork.setState(state => ({ busy: { ...state.busy, [key]: false } }))
    }
  }
}
export function applyH3PromptVersion(nodeId: string, version: H3PromptVersion): void {
  requireWorkbenchScope()
  const node = useRFStore.getState().nodes.find(entry => entry.id === nodeId)
  if (!node || node.data.status === 'running' || node.data.status === 'queued') throw new Error('节点不存在或正在生成，未替换提示词')
  if (!h3PromptVersionMatchesInput(inputs(nodeId), version, node.data.h3PromptAppliedId)) throw new Error('原稿、模型参数或参考图已变化，请重新适配；候选稿仍然保留')
  useRFStore.getState().updateNodeData(nodeId, { prompt: version.prompt, h3PromptCandidateId: null, h3PromptAppliedId: version.id })
  useUIStore.getState().setDirty(true)
}

export function isAutoDlH3Connection(connection: ModelConnection | null | undefined): boolean {
  return Boolean(connection && (connection.provider === 'autodl' || connection.protocol === 'autodl-comfyui'))
}

export type StudioH3WorkflowSpec = {
  workflow: H3WorkflowConfig
  resolutions: string[]
  defaultResolution: string
  ratioSupported: boolean
}

function normalizeH3Ratio(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim().replace(/\s+/g, '') : ''
  if (raw === '16:9' || raw === '9:16' || raw === '1:1') return raw
  return '16:9'
}

export function resolveH3WorkflowSpecForConnection(connection: ModelConnection, ratioInput: unknown): StudioH3WorkflowSpec {
  const ratio = normalizeH3Ratio(ratioInput)
  const workflow = resolveH3WorkflowConfig({ model: connection.model, meta: connection.meta })
  const suffixMap: Record<string, string> = { '16:9': '横', '9:16': '竖', '1:1': '(1:1)' }
  const suffix = suffixMap[ratio] ?? '横'
  const matchedForRatio = workflow.resolutionValues
    .filter(item => item.endsWith(suffix))
    .map(item => item.slice(0, item.length - suffix.length))
  const fallbackAll = [...new Set(workflow.resolutionValues.map(item => item.replace(/(?:横|竖|\(1:1\))$/, '')))]
  const resolutions = matchedForRatio.length ? matchedForRatio : fallbackAll
  const defaultResolution = resolutions.includes('768p') ? '768p' : (resolutions[0] ?? '768p')
  return {
    workflow,
    resolutions,
    defaultResolution,
    ratioSupported: matchedForRatio.length > 0,
  }
}

export type StudioH3PromptStatus = {
  ratio: string
  resolution: string
  resolutions: string[]
  maxDuration: number
  duration: number
  ratioSupported: boolean
  matched: H3PromptVersion | null
  applied: H3PromptVersion | null
  latestForModel: H3PromptVersion | null
  isStale: boolean
  issue: string | null
}

export function inspectStudioH3PromptStatus(
  nodeId: string,
  connection: ModelConnection,
  preferredResolution?: string,
): StudioH3PromptStatus | null {
  const state = useRFStore.getState()
  const node = state.nodes.find(entry => entry.id === nodeId)
  if (!node || !node.data || node.data.kind !== 'video') return null
  const data = node.data as Record<string, unknown>
  const baseInput = collectH3PromptInputs(state.nodes, state.edges, nodeId, h3StyleImages(node))
  const ratio = normalizeH3Ratio(baseInput.aspect || data.videoSize || data.aspect)
  let spec: StudioH3WorkflowSpec
  try {
    spec = resolveH3WorkflowSpecForConnection(connection, ratio)
  } catch (err) {
    return {
      ratio,
      resolution: '768p',
      resolutions: ['768p'],
      maxDuration: 15,
      duration: baseInput.duration,
      ratioSupported: false,
      matched: null,
      applied: null,
      latestForModel: null,
      isStale: false,
      issue: err instanceof Error ? err.message : 'H3 工作流规格配置无效',
    }
  }
  const currentResRaw = typeof data.videoResolution === 'string' && data.videoResolution.trim()
    ? data.videoResolution.trim()
    : (typeof data.resolution === 'string' ? data.resolution.trim() : '')
  const resolution = spec.resolutions.includes(currentResRaw)
    ? currentResRaw
    : (preferredResolution && spec.resolutions.includes(preferredResolution) ? preferredResolution : spec.defaultResolution)

  const evalInput = {
    ...baseInput,
    targetModel: connection.requestModelKey,
    aspect: ratio,
    resolution,
  }
  const versions = h3PromptVersions(data)
  const applied = versions.find(v => v.id === data.h3PromptAppliedId) ?? null
  const matchedApplied = applied && h3PromptVersionMatchesInput(evalInput, applied, data.h3PromptAppliedId) ? applied : null
  const matched = matchedApplied
    ?? [...versions].reverse().find(v => h3PromptVersionMatchesInput(evalInput, v, data.h3PromptAppliedId))
    ?? null
  const latestForModel = [...versions].reverse().find(v => v.targetModel === connection.requestModelKey) ?? applied

  let issue: string | null = null
  if (!spec.ratioSupported) {
    issue = `当前 H3 工作流不支持 ${ratio} 画幅`
  } else if (evalInput.duration > spec.workflow.maxDuration) {
    issue = `H3 最长支持 ${spec.workflow.maxDuration} 秒，当前为 ${evalInput.duration} 秒`
  } else if (evalInput.references.length < spec.workflow.minImages || evalInput.references.length > spec.workflow.maxImages) {
    issue = `H3 需要 ${spec.workflow.minImages}–${spec.workflow.maxImages} 张参考图，当前为 ${evalInput.references.length} 张`
  }

  return {
    ratio,
    resolution,
    resolutions: spec.resolutions,
    maxDuration: spec.workflow.maxDuration,
    duration: evalInput.duration,
    ratioSupported: spec.ratioSupported,
    matched,
    applied,
    latestForModel,
    isStale: Boolean(!matched && latestForModel),
    issue,
  }
}

export function updateShotH3Resolution(nodeId: string, resolution: string): void {
  const node = useRFStore.getState().nodes.find(entry => entry.id === nodeId)
  if (!node || node.data.kind !== 'video') return
  useRFStore.getState().updateNodeData(nodeId, { videoResolution: resolution, resolution })
  useUIStore.getState().setDirty(true)
}

export function updateStudioH3PromptText(nodeId: string, versionId: string, nextPrompt: string): void {
  const trimmed = nextPrompt.trim()
  if (!trimmed) throw new Error('H3 英文提示词不能为空')
  const node = useRFStore.getState().nodes.find(entry => entry.id === nodeId)
  if (!node || node.data.kind !== 'video') throw new Error('视频节点不存在')
  const versions = h3PromptVersions(node.data as Record<string, unknown>)
  const target = versions.find(v => v.id === versionId)
  if (!target) throw new Error('未找到对应的 H3 英文稿版本')
  const nextVersions = versions.map(v => v.id === versionId ? { ...v, prompt: trimmed } : v)
  useRFStore.getState().updateNodeData(nodeId, {
    h3PromptVersions: nextVersions,
    h3PromptAppliedId: versionId,
    h3PromptCandidateId: null,
  })
  useUIStore.getState().setDirty(true)
}

export function prepareNodeForH3Connection(
  nodeId: string,
  connection: ModelConnection,
  preferredResolution?: string,
): { ratio: string; resolution: string; duration: number; workflow: H3WorkflowConfig } {
  const state = useRFStore.getState()
  const node = state.nodes.find(entry => entry.id === nodeId)
  if (!node || node.data.kind !== 'video') throw new Error('视频节点不存在')
  const data = node.data as Record<string, unknown>
  const baseInput = collectH3PromptInputs(state.nodes, state.edges, nodeId, h3StyleImages(node))
  const ratio = normalizeH3Ratio(baseInput.aspect || data.videoSize || data.aspect)
  const spec = resolveH3WorkflowSpecForConnection(connection, ratio)
  if (!spec.ratioSupported) {
    throw new Error(`当前 H3 工作流「${connection.name}」不支持 ${ratio} 画幅，请切换画幅或改用其他 H3 工作流`)
  }
  if (baseInput.duration < 1 || baseInput.duration > spec.workflow.maxDuration) {
    throw new Error(`当前 H3 工作流「${connection.name}」仅支持 1–${spec.workflow.maxDuration} 秒，当前分镜目标为 ${baseInput.duration} 秒`)
  }
  if (baseInput.references.length < spec.workflow.minImages || baseInput.references.length > spec.workflow.maxImages) {
    throw new Error(`当前 H3 工作流需要 ${spec.workflow.minImages}–${spec.workflow.maxImages} 张参考图，当前为 ${baseInput.references.length} 张`)
  }
  const currentResRaw = typeof data.videoResolution === 'string' && data.videoResolution.trim()
    ? data.videoResolution.trim()
    : (typeof data.resolution === 'string' ? data.resolution.trim() : '')
  const resolution = spec.resolutions.includes(currentResRaw)
    ? currentResRaw
    : (preferredResolution && spec.resolutions.includes(preferredResolution) ? preferredResolution : spec.defaultResolution)
  if (!spec.workflow.resolutionValues.includes(h3ResolutionValue(resolution, ratio))) {
    throw new Error(`当前 H3 工作流不支持 ${resolution} · ${ratio} 规格`)
  }

  const patch: Record<string, unknown> = {
    videoModel: connection.requestModelKey,
    model: connection.requestModelKey,
    modelLabel: connection.name,
    videoSize: ratio,
    aspect: ratio,
    videoResolution: resolution,
    resolution,
  }
  useRFStore.getState().updateNodeData(nodeId, patch)
  useUIStore.getState().setDirty(true)
  return { ratio, resolution, duration: baseInput.duration, workflow: spec.workflow }
}

export function cancelStudioH3Adaptation(nodeId: string): boolean {
  try {
    const scope = requireWorkbenchScope()
    const key = `${scope.provenance}:${nodeId}`
    const active = activeRequests.get(key)
    if (!active) return false
    activeRequests.delete(key)
    active.abort()
    useH3PromptWork.setState(state => ({
      busy: { ...state.busy, [key]: false },
      errors: { ...state.errors, [key]: '' },
      notices: { ...state.notices, [key]: '已取消 H3 提示词适配，中文原稿保留' },
    }))
    return true
  } catch {
    return false
  }
}

/**
 * Studio 非破坏性 H3 适配：
 * - 若当前分镜已有匹配原稿/参考图/规格的 H3 英文稿缓存（且未指定 force），直接复用并绑定；
 * - 否则自动调用当前看图推理模型转写 H3 英文 6 段格式并绑定为 h3PromptAppliedId；
 * - 全程绝不覆盖 node.data.prompt（中文原稿完整保留给豆包、黑马与第③步分镜表）。
 */
export async function adaptH3PromptForStudio(
  nodeId: string,
  connection: ModelConnection,
  options?: { force?: boolean; preferredResolution?: string; signal?: AbortSignal; onStatus?: (message: string) => void },
): Promise<{ version: H3PromptVersion; fromCache: boolean }> {
  const scope = requireWorkbenchScope()
  const key = `${scope.provenance}:${nodeId}`
  if (activeRequests.has(key)) {
    throw new Error('该分镜正在适配 H3 提示词，请稍候')
  }

  const prepared = prepareNodeForH3Connection(nodeId, connection, options?.preferredResolution)
  const currentInput = inputs(nodeId)
  const currentNode = useRFStore.getState().nodes.find(entry => entry.id === nodeId)
  if (!currentNode) throw new Error('视频节点不存在')
  if (currentNode.data.status === 'running' || currentNode.data.status === 'queued') {
    throw new Error('请等待当前视频任务结束后再适配 H3 提示词')
  }

  const versions = h3PromptVersions(currentNode.data as Record<string, unknown>)
  const cached = !options?.force
    ? (versions.find(v => v.id === currentNode.data.h3PromptAppliedId && h3PromptVersionMatchesInput(currentInput, v, currentNode.data.h3PromptAppliedId))
      ?? [...versions].reverse().find(v => h3PromptVersionMatchesInput(currentInput, v, currentNode.data.h3PromptAppliedId)))
    : undefined

  if (cached) {
    if (currentNode.data.h3PromptAppliedId !== cached.id) {
      useRFStore.getState().updateNodeData(nodeId, { h3PromptAppliedId: cached.id, h3PromptCandidateId: null })
      useUIStore.getState().setDirty(true)
    }
    return { version: cached, fromCache: true }
  }

  const controller = new AbortController()
  const forwardAbort = () => controller.abort()
  if (options?.signal) {
    if (options.signal.aborted) throw new Error('已取消 H3 适配')
    options.signal.addEventListener('abort', forwardAbort, { once: true })
  }
  const { signal } = controller
  activeRequests.set(key, controller)
  useH3PromptWork.setState(state => ({
    busy: { ...state.busy, [key]: true },
    errors: { ...state.errors, [key]: '' },
    notices: { ...state.notices, [key]: '' },
  }))

  try {
    options?.onStatus?.('正在准备看图推理模型…')
    let chatRequest: Awaited<ReturnType<typeof loadSelectedChatModel>>['request']
    try {
      chatRequest = (await loadSelectedChatModel(readStoredChatModelValue())).request
    } catch (cause) {
      const base = cause instanceof Error ? cause.message : String(cause)
      throw new Error(`${base}（H3 自动转英文需要一个已选择的看图对话模型，可在「① 剧本与小M」顶部选择）`)
    }
    signal.throwIfAborted()
    if (chatRequest.field !== 'modelKey') {
      throw new Error('请先在「① 剧本与小M」选择已配置的看图推理模型，用于自动转换 H3 英文提示词')
    }

    assertWorkbenchScope(scope)
    options?.onStatus?.(`正在保存分镜规格（${prepared.resolution} · ${prepared.ratio}）…`)
    await persistCodexCanvasBeforeDispatch({
      flowId: scope.chapterId ? null : scope.flowId,
      chapterId: scope.chapterId ?? null,
    })
    signal.throwIfAborted()
    assertWorkbenchScope(scope)

    const freshInput = inputs(nodeId)
    const inputKey = h3PromptInputKey(freshInput)
    options?.onStatus?.('正在将中文分镜自动转为 H3 英文格式…')

    const response = await fetch(`${API_BASE}/creative-guides/video-prompt/h3`, {
      method: 'POST',
      credentials: 'include',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scope: {
          projectId: scope.projectId,
          flowId: scope.chapterId || scope.flowId,
          ...(scope.chapterId ? { chapterId: scope.chapterId } : {}),
        },
        request: {
          nodeId,
          modelKey: chatRequest.model,
          inputKey,
          ...freshInput,
        },
      }),
    })
    const body: unknown = await response.json()
    signal.throwIfAborted()
    if (!response.ok) {
      throw new Error(body && typeof body === 'object' && 'message' in body ? String(body.message) : 'H3 英文提示词适配失败，中文原稿已保留')
    }
    const result = H3PromptResponseSchema.parse(body)
    if (result.status === 'needs_input') {
      throw new Error(`H3 提示词适配需要补充信息：${result.issues.join('；')}`)
    }
    assertWorkbenchScope(scope)

    const latestNode = useRFStore.getState().nodes.find(entry => entry.id === nodeId)
    if (!latestNode) throw new Error('原分镜节点已移除，未写入 H3 适配稿')
    const latestVersions = h3PromptVersions(latestNode.data as Record<string, unknown>)
    const mergedVersions = latestVersions.some(v => v.id === result.version.id)
      ? latestVersions.map(v => v.id === result.version.id ? result.version : v)
      : [...latestVersions, result.version]

    useRFStore.getState().updateNodeData(nodeId, {
      h3PromptVersions: mergedVersions,
      h3PromptAppliedId: result.version.id,
      h3PromptCandidateId: null,
    })
    useUIStore.getState().setDirty(true)
    useH3PromptWork.setState(state => ({
      notices: { ...state.notices, [key]: '已生成 H3 英文提示词（中文原稿已保留）' },
    }))
    return { version: result.version, fromCache: false }
  } catch (error: unknown) {
    if (!signal.aborted) {
      const msg = error instanceof Error ? error.message : String(error)
      useH3PromptWork.setState(state => ({ errors: { ...state.errors, [key]: msg } }))
    }
    throw error
  } finally {
    if (options?.signal) {
      options.signal.removeEventListener('abort', forwardAbort)
    }
    if (activeRequests.get(key) === controller) {
      activeRequests.delete(key)
      useH3PromptWork.setState(state => ({ busy: { ...state.busy, [key]: false } }))
    }
  }
}
