import { H3_WORKFLOW_ID } from '../../../../../packages/local-models/src/autodl-h3-workflow.mjs'
import { normalizeH3WorkflowId, resolveH3WorkflowConfig, type H3WorkflowPreset } from '../../../../../packages/local-models/src/h3-workflow-config.mjs'
import { H3WorkflowFields } from './H3WorkflowFields'
import React from 'react'
import {
  IconCheck,
  IconKey,
  IconMessage2,
  IconMovie,
  IconPhoto,
  IconPlugConnected,
  IconPlus,
  IconRefresh,
  IconVolume,
  IconWorld,
  IconX,
} from '@tabler/icons-react'
import { modelSettingsComboboxProps, modelSettingsComboboxClasses } from './modelSettingsAppearance'
import './modelSettings.css'
import {
  Accordion,
  Alert,
  Autocomplete,
  Button,
  Group,
  NumberInput,
  PasswordInput,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
  Textarea,
} from '@mantine/core'
import {
  modelConnectionsApi,
  type ModelConnection,
  type ModelConnectionDraft,
  type VideoRelayConfig,
} from './modelConnectionsApi'
import { notifyModelOptionsRefresh } from '../../config/useModelOptions'
import { parseImageModelCatalogConfig } from '../../config/modelCatalogMeta'
import {
  HEIMA_IMAGE_UPLOAD_URL,
  genericRelayImageMeta,
  heimaImageMeta,
  isAicostBaseUrl,
  isHeimaBaseUrl,
} from '../../../../../packages/local-models/src/relay-image-preset.mjs'

const HEIMA_BASE_URL = 'https://api.example.com/v1'
const AICOST_BASE_URL = 'https://api.example.com/v1'

const HEIMA_RECOMMENDED_VIDEO_MODELS = [
  'sd-2.5-720p',
  'seedance-2.5-flash-720p',
  'minimax_h3',
  'wan3.0-720p-3',
  'grok-imagine-video-1.5-preview',
] as const

const AICOST_RECOMMENDED_VIDEO_MODELS = [
  'seedance-2.0-fast',
  'minimax_h3',
  'veo3.1',
  'sora-2',
] as const

type ConnectionKind = ModelConnection['kind']

const KIND_GROUPS: Array<{
  kind: ConnectionKind
  title: string
  hint: string
  addLabel: string
  optional?: boolean
}> = [
  { kind: 'text', title: '文字模型', hint: '剧本创作、分镜拆解与小M 对话', addLabel: '添加文字模型' },
  { kind: 'image', title: '图片模型', hint: '角色、场景与道具资产出图', addLabel: '添加图片模型' },
  { kind: 'video', title: '视频模型', hint: '成片工作台外部 API（支持一连接多模型）', addLabel: '添加视频模型' },
  { kind: 'audio', title: '语音模型', hint: '旁白与配音合成', addLabel: '添加语音模型', optional: true },
]

const KIND_ICONS: Record<ConnectionKind, typeof IconMessage2> = {
  text: IconMessage2,
  image: IconPhoto,
  video: IconMovie,
  audio: IconVolume,
}

const emptyDraft = (kind: ConnectionKind = 'text'): ModelConnectionDraft => {
  const protocol = ({ text: 'chat', image: 'images', video: 'videos', audio: 'speech' } as const)[kind]
  const defaultName = ({ text: '黑马 API', image: '黑马图片', video: '黑马视频', audio: '黑马语音' } as const)[kind]
  return {
    name: defaultName,
    provider: 'openai-compatible',
    baseUrl: HEIMA_BASE_URL,
    model: '',
    kind,
    protocol,
    timeoutMs: 900_000,
    enabled: true,
    ...(kind === 'video' ? { meta: { videoRelay: { referenceTransport: 'auto', imageUploadUrl: HEIMA_IMAGE_UPLOAD_URL } } } : {}),
  }
}

function getProviderPresetKey(draft: Pick<ModelConnectionDraft, 'provider' | 'protocol' | 'baseUrl'>): string {
  if (draft.protocol === 'volcengine-ark') return 'volcengine-ark'
  if (draft.protocol === 'minimax-video') return 'minimax-video'
  if (draft.provider === 'autodl') return 'autodl'
  if (draft.provider === 'deepseek') return 'deepseek'
  if (isHeimaBaseUrl(draft.baseUrl)) return 'heima'
  if (isAicostBaseUrl(draft.baseUrl)) return 'aicost'
  return 'openai-compatible'
}

function getProviderBadge(item: Pick<ModelConnection, 'provider' | 'protocol' | 'baseUrl'>): { label: string; tone: string } {
  if (item.provider === 'autodl') return { label: 'AutoDL H3', tone: 'amber' }
  if (item.provider === 'deepseek') return { label: 'DeepSeek 官方', tone: 'blue' }
  if (item.protocol === 'volcengine-ark') return { label: '火山方舟·即梦', tone: 'cyan' }
  if (item.protocol === 'minimax-video') return { label: 'MiniMax 海螺', tone: 'cyan' }
  if (isHeimaBaseUrl(item.baseUrl)) return { label: '黑马 API', tone: 'brand' }
  if (isAicostBaseUrl(item.baseUrl)) return { label: 'AICost API', tone: 'teal' }
  return { label: '通用中转', tone: 'neutral' }
}

function extractHost(baseUrl: string): string {
  try {
    return new URL(baseUrl).host
  } catch {
    return baseUrl
  }
}

function isLikelyVideoModel(modelId: string): boolean {
  return /(?:^|[-_/])(?:sd|seedance|video|veo|sora|wan|kling|vidu|hailuo|minimax_h3|h3|grok-imagine-video|runway|luma|pika|jimeng|cogvideo|pixverse)/i.test(
    modelId,
  )
}

function getDraftVideoModels(draft: ModelConnectionDraft): string[] {
  const raw = draft.meta?.videoModels
  if (!Array.isArray(raw)) return []
  return raw.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
}

function getDraftVideoRelay(draft: ModelConnectionDraft): VideoRelayConfig {
  const raw = draft.meta?.videoRelay
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
}

function stripJsonAdvancedMeta(meta: ModelConnection['meta']): string {
  if (!meta || typeof meta !== 'object') return ''
  const rest = { ...meta }
  delete rest.videoModels
  delete rest.videoRelay
  delete rest.h3Workflow
  if (Object.keys(rest).length === 0) return ''
  return JSON.stringify(rest, null, 2)
}

export function LocalModelSettings({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void } = {}): JSX.Element {
  const [items, setItems] = React.useState<ModelConnection[]>([])
  const [workflows, setWorkflows] = React.useState<H3WorkflowPreset[]>([])
  const [draft, setDraft] = React.useState<ModelConnectionDraft>(() => emptyDraft('text'))
  const [key, setKey] = React.useState('')
  const [models, setModels] = React.useState<string[]>([])
  const [showAllFetchedModels, setShowAllFetchedModels] = React.useState(false)
  const [customVideoModelInput, setCustomVideoModelInput] = React.useState('')
  const [capabilities, setCapabilities] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [togglingId, setTogglingId] = React.useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [message, setMessage] = React.useState<string | null>(null)
  const [justSavedId, setJustSavedId] = React.useState<string | null>(null)
  const [editorOpen, setEditorOpen] = React.useState(false)
  const [kindLocked, setKindLocked] = React.useState(false)
  const [advancedOpen, setAdvancedOpen] = React.useState<string | null>(null)

  const baseline = React.useRef(JSON.stringify({ draft, key, capabilities }))
  React.useEffect(() => {
    onDirtyChange?.(JSON.stringify({ draft, key, capabilities }) !== baseline.current)
  }, [draft, key, capabilities, onDirtyChange])

  React.useEffect(() => {
    let active = true
    Promise.all([modelConnectionsApi.list(), modelConnectionsApi.workflows()])
      .then(([value, presets]) => {
        if (active) {
          setItems(value)
          setWorkflows(presets)
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : '无法读取模型连接或工作流预设')
      })
    return () => {
      active = false
    }
  }, [])

  const perform = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await action()
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }

  const openNewEditor = (kind: ConnectionKind = 'text'): void => {
    const nextDraft = emptyDraft(kind)
    baseline.current = JSON.stringify({ draft: nextDraft, key: '', capabilities: '' })
    setDraft(nextDraft)
    setKey('')
    setCapabilities('')
    setModels([])
    setShowAllFetchedModels(false)
    setCustomVideoModelInput('')
    setMessage(null)
    setError(null)
    setAdvancedOpen(null)
    setConfirmDeleteId(null)
    setKindLocked(true)
    setEditorOpen(true)
  }

  const edit = (item: ModelConnection): void => {
    setEditorOpen(true)
    setKindLocked(true)
    setConfirmDeleteId(null)
    const { id, name, provider, baseUrl, model, kind, protocol, timeoutMs, enabled, meta } = item
    const nextCapabilities = provider !== 'autodl' ? stripJsonAdvancedMeta(meta) : ''
    const nextDraft: ModelConnectionDraft = {
      id,
      name,
      provider,
      baseUrl,
      model,
      kind,
      protocol,
      timeoutMs,
      enabled,
      ...(provider === 'autodl'
        ? { meta: { h3Workflow: resolveH3WorkflowConfig(item) } }
        : meta
          ? { meta }
          : {}),
    }
    baseline.current = JSON.stringify({ draft: nextDraft, key: '', capabilities: nextCapabilities })
    setDraft(nextDraft)
    setCapabilities(nextCapabilities)
    setKey('')
    setModels([])
    setShowAllFetchedModels(false)
    setCustomVideoModelInput('')
    setError(null)
    setMessage(null)
  }

  const handleToggleEnabled = async (item: ModelConnection, nextEnabled: boolean): Promise<void> => {
    setTogglingId(item.id)
    setError(null)
    setMessage(null)
    try {
      const { id, name, provider, baseUrl, model, kind, protocol, timeoutMs, meta } = item
      await modelConnectionsApi.save({
        id,
        name,
        provider,
        baseUrl,
        model,
        kind,
        protocol,
        timeoutMs,
        enabled: nextEnabled,
        ...(meta ? { meta } : {}),
      })
      setItems(await modelConnectionsApi.list())
      notifyModelOptionsRefresh()
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : '切换启用状态失败')
    } finally {
      setTogglingId(null)
    }
  }

  const autodl = draft.provider === 'autodl'
  const isVideoRelay = draft.kind === 'video' && draft.protocol === 'videos'
  const presetKey = getProviderPresetKey(draft)
  const hideBaseUrlInput = presetKey === 'heima' || presetKey === 'aicost'
  const showEditor = editorOpen || items.length === 0
  const isPurposeLocked = kindLocked && items.length > 0
  const selectedVideoModels = getDraftVideoModels(draft)
  const videoRelay = getDraftVideoRelay(draft)

  const providerOptions = React.useMemo(() => {
    const all = [
      { value: 'heima', label: '黑马 API', kinds: ['text', 'image', 'video', 'audio'] },
      { value: 'aicost', label: 'AICost API', kinds: ['text', 'image', 'video', 'audio'] },
      { value: 'openai-compatible', label: '中转 API（OpenAI 兼容）', kinds: ['text', 'image', 'video', 'audio'] },
      { value: 'volcengine-ark', label: '火山引擎方舟（即梦 Seedance 视频）', kinds: ['video'] },
      { value: 'minimax-video', label: 'MiniMax（海螺 / A2 视频）', kinds: ['video'] },
      { value: 'deepseek', label: 'DeepSeek 官方 API', kinds: ['text'] },
      { value: 'autodl', label: 'AutoDL ComfyUI（H3 视频）', kinds: ['video'] },
    ]
    const list = isPurposeLocked ? all.filter((opt) => opt.kinds.includes(draft.kind)) : all
    return list.map(({ value, label }) => ({ value, label }))
  }, [draft.kind, isPurposeLocked])

  const kindDisplayLabel: Record<ConnectionKind, string> = {
    text: '文字 · 对话 / 剧本',
    image: '图片 · 资产出图',
    video: '视频 · 成片生成',
    audio: '语音 · 配音合成',
  }

  const updateVideoModels = (nextList: string[]) => {
    const deduped = Array.from(new Set(nextList.map((m) => m.trim()).filter(Boolean)))
    setDraft((prev) => {
      const prevMeta = { ...(prev.meta ?? {}) }
      if (deduped.length > 0) prevMeta.videoModels = deduped
      else delete prevMeta.videoModels
      return {
        ...prev,
        ...(deduped.length > 0 ? { model: '' } : {}),
        meta: Object.keys(prevMeta).length > 0 ? prevMeta : undefined,
      }
    })
  }

  const toggleVideoModel = (modelId: string) => {
    const exists = selectedVideoModels.includes(modelId)
    updateVideoModels(exists ? selectedVideoModels.filter((m) => m !== modelId) : [...selectedVideoModels, modelId])
  }

  const addCustomVideoModel = () => {
    const trimmed = customVideoModelInput.trim()
    if (!trimmed) return
    updateVideoModels([...selectedVideoModels, trimmed])
    setCustomVideoModelInput('')
  }

  const updateVideoRelay = (patch: Partial<VideoRelayConfig>) => {
    setDraft((prev) => {
      const current = getDraftVideoRelay(prev)
      const merged: VideoRelayConfig = { ...current, ...patch }
      if (!merged.imageUploadUrl?.trim()) delete merged.imageUploadUrl
      if (!merged.referenceTransport || merged.referenceTransport === 'auto') {
        if (!merged.imageUploadUrl) delete merged.referenceTransport
      }
      if (!merged.imageField || merged.imageField === 'auto') delete merged.imageField
      const prevMeta = { ...(prev.meta ?? {}) }
      if (Object.keys(merged).length > 0) prevMeta.videoRelay = merged
      else delete prevMeta.videoRelay
      return { ...prev, meta: Object.keys(prevMeta).length > 0 ? prevMeta : undefined }
    })
  }

  const workflowLabelById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const preset of workflows) map.set(preset.id, preset.label)
    return map
  }, [workflows])

  const fetchedVideoCandidates = React.useMemo(() => {
    if (showAllFetchedModels) return models
    const filtered = models.filter(isLikelyVideoModel)
    return filtered.length > 0 ? filtered : models
  }, [models, showAllFetchedModels])

  const recommendedVideoModels =
    presetKey === 'heima'
      ? HEIMA_RECOMMENDED_VIDEO_MODELS
      : presetKey === 'aicost'
        ? AICOST_RECOMMENDED_VIDEO_MODELS
        : ([] as readonly string[])

  const fetchModelCatalog = () =>
    void perform(async () => {
      const values = await modelConnectionsApi.models({
        id: draft.id,
        provider: draft.provider,
        baseUrl: draft.baseUrl,
        timeoutMs: draft.timeoutMs,
        ...(key ? { apiKey: key } : {}),
      })
      setModels(values)
      setShowAllFetchedModels(false)
      if (isVideoRelay) {
        const videoCount = values.filter(isLikelyVideoModel).length
        setMessage(
          values.length
            ? `已读取 ${values.length} 个模型（识别到 ${videoCount} 个视频模型），点击下方标签即可勾选。`
            : '接口返回空列表，请在上方手动输入模型 ID 添加。',
        )
      } else {
        setMessage(
          values.length
            ? `已读取 ${values.length} 个模型，请在模型 ID 输入框中选择。`
            : '接口返回空列表，请向服务商确认模型 ID 后手动填写。',
        )
      }
    })

  return (
    <Stack className="local-model-settings" gap="sm">
      <div className="settings-section-heading">
        <h2 className="settings-section-title">连接模型 API</h2>
        <Text className="local-models-billing-note" size="xs" c="dimmed">API 调用由服务商收费，保存连接不会发起生成请求。</Text>
      </div>

      {!showEditor && message ? (
        <div className="lm-success-banner" role="status">
          <IconCheck size={16} />
          <span>{message}</span>
        </div>
      ) : null}

      {!showEditor && (
        <>
          <Group className="local-models-list-heading" justify="space-between">
            <Text className="local-models-section-title" fw={600} size="md">
              我的连接 <span className="local-models-count">{items.length}</span>
            </Text>
          </Group>

          <Stack className="local-models-grouped-list" gap={0}>
            {KIND_GROUPS.map((group) => {
              const groupItems = items.filter((item) => item.kind === group.kind)
              if (group.optional && groupItems.length === 0) return null
              const GroupIcon = KIND_ICONS[group.kind]
              return (
                <section className="lm-group" key={group.kind}>
                  <header className="lm-group-header">
                    <div className="lm-group-title-wrap">
                      <GroupIcon size={17} className="lm-group-icon" />
                      <span className="lm-group-title">{group.title}</span>
                      <span className="lm-group-count">{groupItems.length}</span>
                      <span className="lm-group-hint">{group.hint}</span>
                    </div>
                    <button
                      type="button"
                      className="lm-group-add-btn"
                      disabled={busy}
                      onClick={() => openNewEditor(group.kind)}
                    >
                      <IconPlus size={14} />
                      <span>{group.addLabel}</span>
                    </button>
                  </header>

                  {groupItems.length === 0 ? (
                    <div className="lm-group-empty">暂无{group.title}</div>
                  ) : (
                    <div className="lm-card-list">
                      {groupItems.map((item) => {
                        const badge = getProviderBadge(item)
                        const host = extractHost(item.baseUrl)
                        const h3Label = item.provider === 'autodl' ? workflowLabelById.get(item.model) : undefined
                        const curatedVideoModels = Array.isArray(item.meta?.videoModels)
                          ? item.meta.videoModels.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
                          : []
                        const confirmingDelete = confirmDeleteId === item.id

                        return (
                          <div
                            className="lm-card"
                            data-disabled={item.enabled ? undefined : 'true'}
                            data-just-saved={justSavedId === item.id ? 'true' : undefined}
                            key={item.id}
                          >
                            <div className="lm-card-main">
                              <div className="lm-card-top">
                                <Text className="local-models-name" size="md" fw={600} truncate>
                                  {item.name}
                                </Text>
                                <span className={`lm-badge lm-badge--${badge.tone}`}>{badge.label}</span>
                                {!item.enabled && <span className="lm-badge lm-badge--muted">已停用</span>}
                              </div>

                              <div className="lm-card-meta">
                                <span className="lm-card-host">{host}</span>
                                <span className="lm-card-dot">·</span>
                                {h3Label ? (
                                  <span className="lm-card-model">{h3Label}</span>
                                ) : curatedVideoModels.length > 0 ? (
                                  <span className="lm-card-model-chips">
                                    {curatedVideoModels.slice(0, 3).map((m) => (
                                      <span className="lm-mini-chip" key={m}>{m}</span>
                                    ))}
                                    {curatedVideoModels.length > 3 && (
                                      <span className="lm-mini-chip lm-mini-chip--more">
                                        +{curatedVideoModels.length - 3}
                                      </span>
                                    )}
                                  </span>
                                ) : (
                                  <span className="lm-card-model">
                                    {item.model ? `固定模型：${item.model}` : '使用时从接口选择模型'}
                                  </span>
                                )}
                              </div>
                            </div>

                            <Group className="local-models-row-actions" gap={8} wrap="nowrap">
                              <Switch
                                size="xs"
                                color="mingPurple"
                                aria-label={`切换 ${item.name} 启用状态`}
                                checked={item.enabled}
                                disabled={busy || togglingId === item.id}
                                onChange={(e) => void handleToggleEnabled(item, e.currentTarget.checked)}
                              />
                              <Button
                                className="local-models-secondary"
                                color="mingPurple"
                                variant="subtle"
                                size="compact-sm"
                                disabled={busy}
                                onClick={() => edit(item)}
                              >
                                编辑
                              </Button>
                              {confirmingDelete ? (
                                <>
                                  <Button
                                    className="local-models-delete-confirm"
                                    variant="filled"
                                    color="red"
                                    size="compact-xs"
                                    disabled={busy}
                                    onClick={() =>
                                      void perform(async () => {
                                        await modelConnectionsApi.remove(item.id)
                                        setConfirmDeleteId(null)
                                        setItems(await modelConnectionsApi.list())
                                        if (draft.id === item.id) {
                                          setDraft(emptyDraft())
                                          setKey('')
                                          setCapabilities('')
                                          setModels([])
                                        }
                                        notifyModelOptionsRefresh()
                                      })
                                    }
                                  >
                                    确认删除
                                  </Button>
                                  <Button
                                    variant="subtle"
                                    color="gray"
                                    size="compact-xs"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteId(null)}
                                  >
                                    取消
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  className="local-models-delete"
                                  variant="subtle"
                                  color="red"
                                  size="compact-sm"
                                  disabled={busy}
                                  onClick={() => setConfirmDeleteId(item.id)}
                                >
                                  删除
                                </Button>
                              )}
                            </Group>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>
              )
            })}
          </Stack>

          <Text className="local-models-task-note" size="xs" c="dimmed">
            修改或删除连接后，已提交的视频仍可取回。
          </Text>
        </>
      )}

      {showEditor && (
        <Stack className="local-models-editor" gap="md">
          {(draft.id || items.length > 0) && (
            <Group className="local-models-editor-heading" justify="space-between">
              <Text className="local-models-section-title" fw={600} size="md">
                {draft.id
                  ? `编辑模型 · ${draft.name}`
                  : KIND_GROUPS.find((g) => g.kind === draft.kind)?.addLabel ?? '添加模型'}
              </Text>
              {items.length > 0 && (
                <Button
                  className="local-models-secondary"
                  color="mingPurple"
                  variant="subtle"
                  size="compact-sm"
                  disabled={busy}
                  onClick={() => {
                    const resetDraft = emptyDraft()
                    baseline.current = JSON.stringify({ draft: resetDraft, key: '', capabilities: '' })
                    setDraft(resetDraft)
                    setKey('')
                    setCapabilities('')
                    setEditorOpen(false)
                  }}
                >
                  返回连接列表
                </Button>
              )}
            </Group>
          )}

          <div className="local-models-field-pair">
            <Select
              comboboxProps={modelSettingsComboboxProps}
              classNames={modelSettingsComboboxClasses}
              className="local-models-field local-models-provider"
              leftSection={<IconPlugConnected className="local-models-field-icon" size={16} />}
              label="服务商"
              allowDeselect={false}
              value={presetKey}
              data={providerOptions}
              disabled={busy}
              onChange={(value) => {
                const lockedKind = isPurposeLocked ? draft.kind : null
                if (value === 'heima') {
                  const nextKind = lockedKind ?? (draft.provider === 'autodl' || draft.provider === 'deepseek' ? 'text' : draft.kind)
                  const nextProtocol = ({ text: 'chat', image: 'images', video: 'videos', audio: 'speech' } as const)[nextKind]
                  setDraft({
                    ...draft,
                    name: draft.id ? draft.name : ({ text: '黑马 API', image: '黑马图片', video: '黑马视频', audio: '黑马语音' } as const)[nextKind],
                    provider: 'openai-compatible',
                    baseUrl: HEIMA_BASE_URL,
                    model: draft.id ? draft.model : '',
                    kind: nextKind,
                    protocol: nextProtocol,
                    meta: nextKind === 'video' ? { videoRelay: { referenceTransport: 'auto', imageUploadUrl: HEIMA_IMAGE_UPLOAD_URL } } : undefined,
                  })
                  setModels([])
                  setCapabilities('')
                  return
                }
                if (value === 'aicost') {
                  const nextKind = lockedKind ?? (draft.provider === 'autodl' || draft.provider === 'deepseek' ? 'video' : draft.kind)
                  const nextProtocol = ({ text: 'chat', image: 'images', video: 'videos', audio: 'speech' } as const)[nextKind]
                  setDraft({
                    ...draft,
                    name: draft.id ? draft.name : ({ text: 'AICost 文字', image: 'AICost 图片', video: 'AICost 视频', audio: 'AICost 语音' } as const)[nextKind],
                    provider: 'openai-compatible',
                    baseUrl: AICOST_BASE_URL,
                    model: draft.id ? draft.model : '',
                    kind: nextKind,
                    protocol: nextProtocol,
                    meta: nextKind === 'video' ? { videoRelay: { referenceTransport: 'multipart' } } : undefined,
                  })
                  setModels([])
                  setCapabilities('')
                  return
                }
                if (value === 'volcengine-ark') {
                  setDraft({
                    ...draft,
                    name: draft.id ? draft.name : '火山引擎 · 即梦 Seedance',
                    provider: 'openai-compatible',
                    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
                    model: draft.model || 'doubao-seedance-2-0-pro',
                    kind: 'video',
                    protocol: 'volcengine-ark',
                    meta: undefined,
                  })
                  setModels([])
                  setCapabilities('')
                  return
                }
                if (value === 'minimax-video') {
                  setDraft({
                    ...draft,
                    name: draft.id ? draft.name : 'MiniMax · 海螺视频',
                    provider: 'openai-compatible',
                    baseUrl: 'https://api.minimaxi.com/v1',
                    model: draft.model || 'MiniMax-Hailuo-02',
                    kind: 'video',
                    protocol: 'minimax-video',
                    meta: undefined,
                  })
                  setModels([])
                  setCapabilities('')
                  return
                }
                if (value !== 'deepseek' && value !== 'openai-compatible' && value !== 'autodl') return
                const nextKind: ConnectionKind =
                  value === 'autodl'
                    ? 'video'
                    : value === 'deepseek'
                      ? 'text'
                      : lockedKind ?? 'text'
                const nextProtocol =
                  value === 'autodl'
                    ? ('autodl-comfyui' as const)
                    : ({ text: 'chat', image: 'images', video: 'videos', audio: 'speech' } as const)[nextKind]
                setDraft({
                  ...draft,
                  name: draft.id
                    ? draft.name
                    : value === 'deepseek'
                      ? 'DeepSeek 官方'
                      : value === 'autodl'
                        ? 'AutoDL H3'
                        : draft.name,
                  provider: value,
                  baseUrl:
                    value === 'deepseek'
                      ? 'https://api.deepseek.com'
                      : value === 'autodl'
                        ? 'https://autodl.art/api/v1'
                        : '',
                  model: value === 'autodl' ? H3_WORKFLOW_ID : '',
                  kind: nextKind,
                  protocol: nextProtocol,
                  meta: undefined,
                })
                setModels([])
                setCapabilities('')
              }}
            />
            {isPurposeLocked ? (
              <div className="lm-locked-purpose">
                <span className="lm-locked-purpose__label">模型用途</span>
                <div className="lm-locked-purpose__value">
                  {React.createElement(KIND_ICONS[draft.kind], { size: 15, className: 'lm-group-icon' })}
                  <span>{kindDisplayLabel[draft.kind]}</span>
                </div>
              </div>
            ) : (
              <Select
                className="local-models-choice"
                comboboxProps={modelSettingsComboboxProps}
                classNames={modelSettingsComboboxClasses}
                label="模型用途"
                allowDeselect={false}
                disabled={busy || draft.provider === 'deepseek' || autodl}
                value={draft.kind}
                data={[
                  { value: 'text', label: '文字 · 对话 / 剧本' },
                  { value: 'image', label: '图片生成 / 编辑' },
                  { value: 'video', label: '视频生成' },
                  { value: 'audio', label: '语音合成' },
                ]}
                onChange={(value) => {
                  if (value !== 'text' && value !== 'image' && value !== 'video' && value !== 'audio') return
                  const nextProtocol = ({ text: 'chat', image: 'images', video: 'videos', audio: 'speech' } as const)[value]
                  const nextMeta =
                    value === 'video' && isHeimaBaseUrl(draft.baseUrl)
                      ? { videoRelay: { referenceTransport: 'auto' as const, imageUploadUrl: HEIMA_IMAGE_UPLOAD_URL } }
                      : value === 'video' && isAicostBaseUrl(draft.baseUrl)
                        ? { videoRelay: { referenceTransport: 'multipart' as const } }
                        : undefined
                  setDraft({ ...draft, kind: value, protocol: nextProtocol, meta: nextMeta })
                  setCapabilities('')
                }}
              />
            )}
          </div>

          <TextInput
            className="local-models-field"
            leftSection={<IconPlugConnected className="local-models-field-icon" size={16} />}
            label="连接名称"
            placeholder={autodl ? '例如：H3 影视画质' : isVideoRelay ? '例如：黑马视频 / AICost 备用' : '例如：我的文字接口'}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })}
            disabled={busy}
          />

          {hideBaseUrlInput ? (
            <div className="lm-endpoint-banner">
              <IconWorld size={14} />
              <span>已内置接口地址：<code>{draft.baseUrl}</code></span>
              <span className="lm-endpoint-banner__tip">
                {presetKey === 'heima' && isVideoRelay
                  ? '· 已自动启用黑马配套图床转链'
                  : presetKey === 'aicost' && isVideoRelay
                    ? '· 已自动启用表单多图直传'
                    : '· 换其他中转站可在上方选「中转 API」'}
              </span>
            </div>
          ) : (
            <TextInput
              className="local-models-field"
              leftSection={<IconWorld className="local-models-field-icon" size={16} />}
              label="API 地址"
              description={autodl ? 'AutoDL 官方 ComfyUI API 地址。' : '中转地址通常包含 /v1；按服务商提供的地址填写。'}
              placeholder="https://你的服务商地址/v1"
              value={draft.baseUrl}
              disabled={busy || draft.provider === 'deepseek' || autodl}
              onChange={(event) => setDraft({ ...draft, baseUrl: event.currentTarget.value })}
            />
          )}

          <PasswordInput
            className="local-models-field"
            leftSection={<IconKey className="local-models-field-icon" size={16} />}
            label={autodl ? 'ComfyUI Token' : 'API Key'}
            autoComplete="new-password"
            description={draft.id ? '留空保留原有 Key；密钥不会回显。' : '粘贴服务商提供的密钥，在本机加密保存。'}
            value={key}
            onChange={(event) => setKey(event.currentTarget.value)}
            disabled={busy}
          />

          {isVideoRelay && (
            <div className="lm-video-models-box">
              <div className="lm-video-models-head">
                <div>
                  <div className="lm-video-models-title">成片可用视频模型（可多选）</div>
                  <div className="lm-video-models-desc">
                    勾选后可在成片和重新生成时选用。
                  </div>
                </div>
                <Button
                  className="local-models-secondary"
                  color="mingPurple"
                  variant="light"
                  size="compact-sm"
                  leftSection={<IconRefresh size={14} />}
                  disabled={busy || (!key.trim() && !draft.id) || !draft.baseUrl.trim()}
                  onClick={fetchModelCatalog}
                >
                  读取模型列表
                </Button>
              </div>

              {selectedVideoModels.length > 0 && (
                <div className="lm-selected-chips">
                  {selectedVideoModels.map((modelId) => (
                    <span className="lm-selected-chip" key={modelId}>
                      <span>{modelId}</span>
                      <button
                        type="button"
                        aria-label={`移除 ${modelId}`}
                        disabled={busy}
                        onClick={() => toggleVideoModel(modelId)}
                      >
                        <IconX size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="lm-video-model-input-row">
                <TextInput
                  className="local-models-field lm-video-model-input"
                  size="sm"
                  placeholder="手动输入模型 ID 并回车，例如 sd-2.5-720p"
                  value={customVideoModelInput}
                  disabled={busy}
                  onChange={(e) => setCustomVideoModelInput(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addCustomVideoModel()
                    }
                  }}
                />
                <Button
                  variant="light"
                  color="mingPurple"
                  size="sm"
                  disabled={busy || !customVideoModelInput.trim()}
                  onClick={addCustomVideoModel}
                >
                  添加
                </Button>
              </div>

              {models.length > 0 ? (
                <div className="lm-candidate-section">
                  <div className="lm-candidate-header">
                    <span>从接口读取的候选模型（点击勾选/取消）</span>
                    {models.length > fetchedVideoCandidates.length && (
                      <button
                        type="button"
                        className="lm-link-btn"
                        onClick={() => setShowAllFetchedModels((v) => !v)}
                      >
                        {showAllFetchedModels ? '只看视频模型' : `显示全部 ${models.length} 个`}
                      </button>
                    )}
                  </div>
                  <div className="lm-candidate-chips">
                    {fetchedVideoCandidates.map((modelId) => {
                      const active = selectedVideoModels.includes(modelId)
                      return (
                        <button
                          type="button"
                          key={modelId}
                          className="lm-candidate-chip"
                          data-active={active ? 'true' : undefined}
                          disabled={busy}
                          onClick={() => toggleVideoModel(modelId)}
                        >
                          {active && <IconCheck size={12} />}
                          <span>{modelId}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : recommendedVideoModels.length > 0 ? (
                <div className="lm-candidate-section">
                  <div className="lm-candidate-header">
                    <span>常用视频模型快捷勾选（也可先填 Key 点「读取模型列表」）</span>
                  </div>
                  <div className="lm-candidate-chips">
                    {recommendedVideoModels.map((modelId) => {
                      const active = selectedVideoModels.includes(modelId)
                      return (
                        <button
                          type="button"
                          key={modelId}
                          className="lm-candidate-chip"
                          data-active={active ? 'true' : undefined}
                          disabled={busy}
                          onClick={() => toggleVideoModel(modelId)}
                        >
                          {active && <IconCheck size={12} />}
                          <span>{modelId}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {autodl && <H3WorkflowFields key={draft.id ?? 'new'} draft={draft} presets={workflows} disabled={busy} onChange={setDraft} />}

          <Accordion className="local-models-advanced" variant="default" value={advancedOpen} onChange={setAdvancedOpen}>
            <Accordion.Item className="local-models-advanced-item" value="advanced">
              <Accordion.Control className="local-models-advanced-control">
                高级设置<span className="local-models-advanced-hint">协议、参考图传法、等待上限等</span>
              </Accordion.Control>
              <Accordion.Panel className="local-models-advanced-panel">
                <Stack className="local-models-advanced-fields" gap="md">
                  {isVideoRelay && (
                    <div className="lm-relay-advanced-box">
                      <Select
                        className="local-models-choice"
                        comboboxProps={modelSettingsComboboxProps}
                        classNames={modelSettingsComboboxClasses}
                        label="参考图传输方式"
                        description="不同中转站接收多张参考图的方式略有差异，默认「自动」即可兼容黑马与 AICost。"
                        allowDeselect={false}
                        value={videoRelay.referenceTransport ?? 'auto'}
                        data={[
                          { value: 'auto', label: '自动识别（推荐：有图床走转链，否则表单直传）' },
                          { value: 'multipart', label: '表单多图直传（AICost 等主流 New API 中转）' },
                          { value: 'upload-url', label: '配套图床转 HTTPS 链接（黑马等要求外链的中转）' },
                          { value: 'json-base64', label: 'JSON Base64 直传（部分轻量中转）' },
                        ]}
                        disabled={busy}
                        onChange={(v) => {
                          if (v === 'auto' || v === 'multipart' || v === 'upload-url' || v === 'json-base64') {
                            updateVideoRelay({ referenceTransport: v })
                          }
                        }}
                      />
                      <TextInput
                        className="local-models-field"
                        label="配套图床上传地址（可选）"
                        description="中转站若要求图片必须为 HTTPS 链接，填写服务商提供的免费图床上传接口即可（黑马已自动内置）。"
                        placeholder={HEIMA_IMAGE_UPLOAD_URL}
                        value={videoRelay.imageUploadUrl ?? (presetKey === 'heima' ? HEIMA_IMAGE_UPLOAD_URL : '')}
                        disabled={busy}
                        onChange={(e) => updateVideoRelay({ imageUploadUrl: e.currentTarget.value })}
                      />
                      <Select
                        className="local-models-choice"
                        comboboxProps={modelSettingsComboboxProps}
                        classNames={modelSettingsComboboxClasses}
                        label="参考图字段名"
                        allowDeselect={false}
                        value={videoRelay.imageField ?? 'auto'}
                        data={[
                          { value: 'auto', label: '自动（默认 images，AICost 海螺自动用 reference_images）' },
                          { value: 'images', label: 'images' },
                          { value: 'reference_images', label: 'reference_images' },
                          { value: 'input_reference', label: 'input_reference' },
                        ]}
                        disabled={busy}
                        onChange={(v) => {
                          if (v === 'auto' || v === 'images' || v === 'reference_images' || v === 'input_reference') {
                            updateVideoRelay({ imageField: v })
                          }
                        }}
                      />
                      <Switch
                        color="mingPurple"
                        label="Seedance @image1 引用自动映射"
                        description="开启后，发送时自动把分镜提示词中的「图1 / 图片1」转为 @image1（不改原分镜文案）。"
                        checked={videoRelay.seedanceAtRefs ?? true}
                        disabled={busy}
                        onChange={(e) => updateVideoRelay({ seedanceAtRefs: e.currentTarget.checked })}
                      />
                    </div>
                  )}

                  {!autodl && (draft.kind === 'image' || draft.kind === 'video') ? (
                    <Textarea
                      className="local-models-capabilities"
                      label="自定义模型规格 JSON（可选）"
                      description="黑马图片（GPT-image-2 / 2.5 / 2.6 / Nano-Banana）与 AICost 图片已内置默认预设；其他中转站可按需填写。"
                      value={capabilities}
                      onChange={(event) => setCapabilities(event.currentTarget.value)}
                      minRows={2}
                      autosize
                    />
                  ) : null}

                  {!autodl && (
                    <Autocomplete
                      className="local-models-manual-model"
                      comboboxProps={modelSettingsComboboxProps}
                      classNames={modelSettingsComboboxClasses}
                      label="模型 ID（可选）"
                      description={
                        isVideoRelay
                          ? '上方已多选视频模型时此处保持留空；若只需固定单个模型也可直接填写。'
                          : '通常留空，使用时再选模型；接口不提供模型列表时可手动填写。'
                      }
                      placeholder="留空即可"
                      value={draft.model}
                      data={models}
                      onChange={(value) => setDraft({ ...draft, model: value })}
                      disabled={busy}
                      maxDropdownHeight={220}
                    />
                  )}

                  {!autodl && !isVideoRelay && (
                    <Button
                      className="local-models-secondary"
                      color="mingPurple"
                      variant="light"
                      disabled={busy || (!key.trim() && !draft.id) || (draft.provider !== 'deepseek' && !draft.baseUrl.trim())}
                      onClick={fetchModelCatalog}
                    >
                      读取模型列表
                    </Button>
                  )}

                  {draft.kind === 'text' && (
                    <Select
                      className="local-models-choice"
                      comboboxProps={modelSettingsComboboxProps}
                      classNames={modelSettingsComboboxClasses}
                      label="制作 JSON 输出协议"
                      description="按服务商实际能力选择；保存设置不会付费测试接口。严格 Schema 需要该连接下使用的模型都支持。"
                      value={
                        draft.meta?.textOptions && typeof draft.meta.textOptions === 'object' && 'structuredOutput' in draft.meta.textOptions
                          ? String(draft.meta.textOptions.structuredOutput)
                          : 'json_object'
                      }
                      data={[
                        { value: 'json_object', label: '标准 JSON 模式' },
                        { value: 'json_schema', label: '严格 JSON Schema（需接口支持）' },
                      ]}
                      onChange={(value) => {
                        if (value === 'json_object' || value === 'json_schema') {
                          setDraft({
                            ...draft,
                            meta: {
                              ...draft.meta,
                              textOptions: {
                                ...(draft.meta?.textOptions && typeof draft.meta.textOptions === 'object' ? draft.meta.textOptions : {}),
                                structuredOutput: value,
                              },
                            },
                          })
                        }
                      }}
                      disabled={busy}
                    />
                  )}

                  <Select
                    className="local-models-choice"
                    comboboxProps={modelSettingsComboboxProps}
                    classNames={modelSettingsComboboxClasses}
                    label="接口协议"
                    value={draft.protocol}
                    allowDeselect={false}
                    disabled={busy || draft.provider === 'deepseek' || (draft.kind !== 'text' && draft.kind !== 'video') || autodl}
                    data={
                      autodl
                        ? [{ value: 'autodl-comfyui', label: 'AutoDL ComfyUI Workflow' }]
                        : draft.kind === 'text'
                          ? [
                              { value: 'chat', label: 'Chat Completions' },
                              { value: 'responses', label: 'Responses' },
                            ]
                          : draft.kind === 'video'
                            ? [
                                { value: 'videos', label: 'OpenAI Videos / 通用中转（New API）' },
                                { value: 'volcengine-ark', label: '火山引擎方舟（即梦 Seedance）' },
                                { value: 'minimax-video', label: 'MiniMax（海螺 / A2 视频）' },
                              ]
                            : [
                                { value: 'images', label: 'OpenAI Images' },
                                { value: 'speech', label: 'OpenAI Speech' },
                              ]
                    }
                    onChange={(value) => {
                      if (value === 'chat' || value === 'responses' || value === 'videos' || value === 'volcengine-ark' || value === 'minimax-video') {
                        setDraft({ ...draft, protocol: value })
                      }
                    }}
                  />

                  <NumberInput
                    className="local-models-field"
                    label="请求等待上限（分钟）"
                    description="长篇剧本或制作 JSON 建议至少 15 分钟。到时停止等待，不自动重发。"
                    min={1}
                    max={60}
                    step={1}
                    allowDecimal={false}
                    value={draft.timeoutMs / 60000}
                    disabled={busy}
                    onChange={(value) => {
                      if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 60) {
                        setDraft({ ...draft, timeoutMs: value * 60000 })
                      }
                    }}
                  />

                  <Switch
                    className="local-models-enabled"
                    color="mingPurple"
                    label="启用此连接"
                    checked={draft.enabled}
                    onChange={(event) => setDraft({ ...draft, enabled: event.currentTarget.checked })}
                    disabled={busy}
                  />
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>

          <Group className="local-models-save-row">
            <Button
              className="local-models-primary"
              color="mingPurple"
              loading={busy}
              onClick={() =>
                void perform(async () => {
                  let parsedCapabilities: Record<string, unknown> | undefined
                  if (capabilities.trim()) {
                    const parsed: unknown = JSON.parse(capabilities)
                    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                      throw new Error('模型规格能力必须为 JSON 对象')
                    }
                    parsedCapabilities = parsed as Record<string, unknown>
                  }

                  let meta: Record<string, unknown> | undefined
                  if (autodl) {
                    meta = { h3Workflow: resolveH3WorkflowConfig(draft) }
                  } else if (draft.kind === 'text') {
                    meta = draft.meta
                  } else if (draft.kind === 'image') {
                    meta =
                      parsedCapabilities ??
                      draft.meta ??
                      (isHeimaBaseUrl(draft.baseUrl)
                        ? heimaImageMeta()
                        : isAicostBaseUrl(draft.baseUrl)
                          ? genericRelayImageMeta()
                          : undefined)
                  } else if (draft.kind === 'video') {
                    const merged: Record<string, unknown> = { ...(parsedCapabilities ?? {}) }
                    if (selectedVideoModels.length > 0) merged.videoModels = selectedVideoModels
                    if (Object.keys(videoRelay).length > 0) merged.videoRelay = videoRelay
                    meta = Object.keys(merged).length > 0 ? merged : undefined
                  } else {
                    meta = draft.meta
                  }

                  if (draft.kind === 'image' && draft.enabled && !parseImageModelCatalogConfig(meta)) {
                    throw new Error('启用图片连接前，请填写服务商支持的图片规格参数；未提交生成请求。')
                  }

                  const selectedDraft = autodl
                    ? { ...draft, model: normalizeH3WorkflowId(draft.model), meta }
                    : {
                        ...draft,
                        ...(isVideoRelay && selectedVideoModels.length > 0 ? { model: '' } : {}),
                        meta,
                      }

                  const wasNew = !draft.id
                  const saved = await modelConnectionsApi.save({
                    ...selectedDraft,
                    ...(meta ? { meta } : {}),
                    ...(key ? { apiKey: key } : {}),
                  })
                  const latest = await modelConnectionsApi.list()
                  const nextItems = latest.some((item) => item.id === saved.id)
                    ? latest
                    : [...latest, saved]
                  setItems(nextItems)
                  const resetDraft = emptyDraft()
                  baseline.current = JSON.stringify({ draft: resetDraft, key: '', capabilities: '' })
                  setDraft(resetDraft)
                  setKey('')
                  setCapabilities('')
                  setModels([])
                  setShowAllFetchedModels(false)
                  setCustomVideoModelInput('')
                  setEditorOpen(false)
                  setJustSavedId(saved.id)
                  setMessage(
                    wasNew
                      ? `已添加「${saved.name}」，Key 已在本机加密保存。`
                      : `已保存「${saved.name}」的修改。`,
                  )
                  notifyModelOptionsRefresh()
                })
              }
            >
              {draft.id ? '保存修改' : '添加模型'}
            </Button>
          </Group>
          <Text className="local-models-connection-help" size="sm" c="dimmed">
            {autodl
              ? '可保留多个工作流连接，生成时分别选择。图片及音频按工作流规格发送，不支持上游取消。'
              : isVideoRelay
                ? '勾选常用视频模型并保存后，可直接在「成片」工作台底栏切换使用，无需每次重填。'
                : '保存后可从接口选择模型。'}
          </Text>
        </Stack>
      )}

      {error ? (
        <Alert className="local-models-error" color="red" title="操作未完成">
          {error}
        </Alert>
      ) : null}
      {showEditor && message ? (
        <Text className="local-models-feedback" role="status" size="sm" c="teal">
          {message}
        </Text>
      ) : null}

    </Stack>
  )
}
