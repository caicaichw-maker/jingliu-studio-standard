import { useOrbitReport } from './studioOrbitState'
import React from 'react'
import { Modal, Popover, Select, TextInput, Textarea } from '@mantine/core'
import {
  IconArrowRight,
  IconArrowsMaximize,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCopy,
  IconCrop,
  IconDots,
  IconDownload,
  IconFolderOpen,
  IconLayoutGrid,
  IconLoader2,
  IconMinus,
  IconPencil,
  IconPhoto,
  IconPhotoPlus,
  IconPlus,
  IconRefresh,
  IconSparkles,
  IconUpload,
  IconX,
} from '@tabler/icons-react'
import type { ProProjectAsset } from '../../../../packages/schemas/novel-pro'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import type { ModelConnection } from '../ui/local-models/modelConnectionsApi'
import { preloadModelOptions } from '../config/useModelOptions'
import type { ModelOption } from '../config/models'
import type { StudioAssetCard, StudioAssetType, StudioEpisodeStats } from './studioProjectData'
import { useStudioStore, type StudioPromptEditorTarget, type StudioStep } from './studioStore'
import { isLocalAssetUrl } from '../ui/doubao/localizeDoubaoReferences'
import { revealLocalMediaFile } from '../ui/desktop-media/revealLocalMedia'
import { useRFStore } from '../canvas/store'
import {
  MAX_ASSET_REFERENCE_IMAGES,
  addReferenceUrlToAsset,
  applyHostedImageToAssetNode,
  applyReusedProjectAssetToNode,
  batchGenerateStudioAssets,
  cancelStudioAssetGeneration,
  createStudioAssetNode,
  downloadStudioImage,
  generateStudioAsset,
  importProjectAssetsToCurrentEpisode,
  patchStudioAssetNode,
  persistExternalAssetToLocal,
  recoverStudioAssetTask,
  removeReferenceUrlFromAsset,
  uploadLocalFileToAsset,
  uploadLocalReferenceToAsset,
} from './studioAssetActions'
import { StudioGridSliceModal } from './StudioGridSliceModal'
import { StudioCropMirrorModal } from './StudioCropMirrorModal'
import { StudioImageLightbox, type StudioLightboxImage } from './StudioImageLightbox'
import { StudioSelect, type StudioSelectOption } from './StudioSelect'
import {
  StudioProjectAssetPickerModal,
  type ProjectAssetCandidate,
  type ProjectAssetPickerMode,
} from './StudioProjectAssetPickerModal'
import { NeonJellyAlert, NeonJellyBolt, NeonJellyCyan, NeonJellyViolet } from './StudioMascots'

const ASSET_TYPE_LABEL: Record<StudioAssetType, string> = {
  character: '角色',
  scene: '场景',
  prop: '道具',
}

const RATIO_OPTIONS = ['9:16', '16:9', '1:1', '4:3', '3:4'] as const
const RATIO_SELECT_OPTIONS: readonly StudioSelectOption<string>[] = [
  { value: '9:16', label: '9:16', detail: '竖屏', triggerLabel: '9:16' },
  { value: '16:9', label: '16:9', detail: '横屏', triggerLabel: '16:9' },
  { value: '1:1', label: '1:1', detail: '方图', triggerLabel: '1:1' },
  { value: '4:3', label: '4:3', detail: '经典横', triggerLabel: '4:3' },
  { value: '3:4', label: '3:4', detail: '竖版', triggerLabel: '3:4' },
]

type StudioAssetsStageProps = {
  scope: CreativeGuideScope | null
  assets: StudioAssetCard[]
  stats: StudioEpisodeStats
  imageConnections: ModelConnection[]
  onOpenPromptEditor: (target: StudioPromptEditorTarget) => void
  onOpenModelSettings: () => void
  onGoStep: (step: StudioStep) => void
  onNotify: (message: string, tone?: 'info' | 'success' | 'warn') => void
}

export function StudioAssetsStage({
  scope,
  assets,
  stats,
  imageConnections,
  onOpenPromptEditor,
  onOpenModelSettings,
  onGoStep,
  onNotify,
}: StudioAssetsStageProps): JSX.Element {
  const filter = useStudioStore((s) => s.assetFilter)
  const statusFilter = useStudioStore((s) => s.assetStatusFilter)
  const setStatusFilter = useStudioStore((s) => s.setAssetStatusFilter)
  const selectedModelKey = useStudioStore((s) => s.assetSelectedModelKey)
  const setSelectedModelKey = useStudioStore((s) => s.setAssetSelectedModelKey)
  const setAssetImageModels = useStudioStore((s) => s.setAssetImageModels)
  const batchConcurrency = useStudioStore((s) => s.assetBatchConcurrency)
  const setBatchConcurrency = useStudioStore((s) => s.setAssetBatchConcurrency)
  const scrollTarget = useStudioStore((s) => s.scrollTarget)
  const setActiveScrollItemId = useStudioStore((s) => s.setActiveScrollItemId)

  const [imageModelOptions, setImageModelOptions] = React.useState<ModelOption[]>([])
  const [batchProgress, setBatchProgress] = React.useState<{ done: number; total: number } | null>(null)
  const [busyAssetIds, setBusyAssetIds] = React.useState<Set<string>>(() => new Set())
  const [recoveringAssetIds, setRecoveringAssetIds] = React.useState<Set<string>>(() => new Set())
  const [sliceTarget, setSliceTarget] = React.useState<StudioAssetCard | null>(null)
  const [cropTarget, setCropTarget] = React.useState<StudioAssetCard | null>(null)
  const [lightboxImage, setLightboxImage] = React.useState<StudioLightboxImage | null>(null)
  const [cardMenuAssetId, setCardMenuAssetId] = React.useState<string | null>(null)
  const [assetPickerState, setAssetPickerState] = React.useState<{
    mode: ProjectAssetPickerMode
    targetAssetId: string | null
  } | null>(null)
  const [highlightedAssetId, setHighlightedAssetId] = React.useState<string | null>(null)
  const [brokenImageKeys, setBrokenImageKeys] = React.useState<Set<string>>(() => new Set())
  const [imageReloadNonce, setImageReloadNonce] = React.useState<Record<string, number>>({})
  const autoMirroredKeysRef = React.useRef<Set<string>>(new Set())
  const [createOpen, setCreateOpen] = React.useState(false)
  const [newName, setNewName] = React.useState('')
  const [newType, setNewType] = React.useState<StudioAssetType>('character')
  const [newRatio, setNewRatio] = React.useState<string>('9:16')
  const [newPrompt, setNewPrompt] = React.useState('')
  const [renamingAssetId, setRenamingAssetId] = React.useState<string | null>(null)
  const [renamingAssetName, setRenamingAssetName] = React.useState('')

  const gridScrollRef = React.useRef<HTMLDivElement | null>(null)
  const uploadTargetRef = React.useRef<StudioAssetCard | null>(null)
  const uploadInputRef = React.useRef<HTMLInputElement | null>(null)
  const refUploadTargetRef = React.useRef<StudioAssetCard | null>(null)
  const refUploadInputRef = React.useRef<HTMLInputElement | null>(null)

  // 响应左栏资产点击跳转定位
  React.useEffect(() => {
    if (scrollTarget?.kind !== 'asset') return
    const el = document.getElementById(`jls-asset-${scrollTarget.id}`)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightedAssetId(scrollTarget.id)
    const timer = window.setTimeout(() => {
      setHighlightedAssetId((prev) => (prev === scrollTarget.id ? null : prev))
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [scrollTarget])

  const refreshImageModels = React.useCallback(async () => {
    try {
      const options = await preloadModelOptions('image')
      setImageModelOptions(options)
      setAssetImageModels(
        options.map((opt) => ({
          key: opt.modelKey || opt.value,
          label: opt.label || opt.modelKey || opt.value,
        })),
      )
      const currentKey = useStudioStore.getState().assetSelectedModelKey
      if (!currentKey || !options.some((opt) => (opt.modelKey || opt.value) === currentKey)) {
        const preferred =
          options.find((opt) => /gpt-image-2-1k|nano-banana/i.test(opt.modelKey || opt.value)) ??
          options[0]
        if (preferred) setSelectedModelKey(preferred.modelKey || preferred.value)
      }
    } catch {
      const fallback = imageConnections.find((c) => c.requestModelKey)?.requestModelKey ?? ''
      if (fallback && !useStudioStore.getState().assetSelectedModelKey) {
        setSelectedModelKey(fallback)
      }
    }
  }, [imageConnections, setAssetImageModels, setSelectedModelKey])

  React.useEffect(() => {
    void refreshImageModels()
  }, [refreshImageModels])

  const activeImageModel = React.useMemo(() => {
    const matched = imageModelOptions.find((opt) => (opt.modelKey || opt.value) === selectedModelKey)
    if (matched) {
      return {
        modelKey: matched.modelKey || matched.value,
        label: matched.label || matched.modelKey || matched.value,
      }
    }
    const conn = imageConnections.find((c) => c.requestModelKey)
    return conn ? { modelKey: conn.requestModelKey, label: conn.name } : null
  }, [imageModelOptions, selectedModelKey, imageConnections])

  const splitModelChannelLabel = React.useCallback((rawLabel: string): { main: string; channel?: string } => {
    const sepIndex = rawLabel.indexOf(' · ')
    if (sepIndex > 0 && sepIndex + 3 < rawLabel.length) {
      return {
        channel: rawLabel.slice(0, sepIndex).trim(),
        main: rawLabel.slice(sepIndex + 3).trim(),
      }
    }
    return { main: rawLabel }
  }, [])

  const globalModelSelectOptions = React.useMemo<StudioSelectOption<string>[]>(
    () =>
      imageModelOptions.map((opt) => {
        const key = opt.modelKey || opt.value
        const rawLabel = opt.label || key
        const { main, channel } = splitModelChannelLabel(rawLabel)
        return {
          value: key,
          label: main,
          detail: channel,
          triggerLabel: rawLabel,
        }
      }),
    [imageModelOptions, splitModelChannelLabel],
  )

  const cardModelSelectOptions = React.useMemo<StudioSelectOption<string>[]>(() => {
    const defaultParsed = activeImageModel ? splitModelChannelLabel(activeImageModel.label) : null
    return [
      {
        value: '',
        label: '跟随全局默认',
        detail: defaultParsed ? defaultParsed.main : undefined,
        triggerLabel: activeImageModel ? `默认 · ${activeImageModel.label}` : '默认模型',
      },
      ...imageModelOptions.map((opt) => {
        const key = opt.modelKey || opt.value
        const rawLabel = opt.label || key
        const { main, channel } = splitModelChannelLabel(rawLabel)
        const isGlobal = key === selectedModelKey
        return {
          value: key,
          label: main,
          detail: isGlobal ? (channel ? `${channel} · 全局` : '全局默认') : channel,
          triggerLabel: rawLabel,
        }
      }),
    ]
  }, [activeImageModel, imageModelOptions, selectedModelKey, splitModelChannelLabel])

  const resolveCardImageModel = React.useCallback(
    (asset: StudioAssetCard): { modelKey: string; label: string } | null => {
      if (asset.modelOverrideKey) {
        const matched = imageModelOptions.find(
          (opt) => (opt.modelKey || opt.value) === asset.modelOverrideKey,
        )
        if (matched) {
          return {
            modelKey: matched.modelKey || matched.value,
            label: matched.label || matched.modelKey || matched.value,
          }
        }
        return { modelKey: asset.modelOverrideKey, label: asset.modelOverrideKey }
      }
      return activeImageModel
    },
    [imageModelOptions, activeImageModel],
  )

  const handleChangeCardModel = async (asset: StudioAssetCard, nextKey: string) => {
    const trimmed = nextKey.trim()
    if (!trimmed) {
      await patchStudioAssetNode(
        asset.id,
        { studioModelOverrideKey: undefined, studioModelOverrideLabel: undefined },
        scope,
      )
      onNotify(`「${asset.name}」已恢复跟随全局默认模型`, 'info')
      return
    }
    const matched = imageModelOptions.find((opt) => (opt.modelKey || opt.value) === trimmed)
    const label = matched?.label || trimmed
    await patchStudioAssetNode(
      asset.id,
      { studioModelOverrideKey: trimmed, studioModelOverrideLabel: label },
      scope,
    )
    onNotify(`「${asset.name}」已单独指定模型：${label}`, 'success')
  }

  const visibleAssets = React.useMemo(() => {
    return assets.filter((item) => {
      if (filter !== 'all' && item.type !== filter) return false
      if (statusFilter === 'missing') return item.status !== 'ready'
      if (statusFilter === 'ready') return item.status === 'ready' && Boolean(item.imageUrl)
      return true
    })
  }, [assets, filter, statusFilter])

  // 主区滚动联动左栏高亮（Scroll-Spy）
  React.useEffect(() => {
    const root = gridScrollRef.current
    if (!root || visibleAssets.length === 0 || typeof IntersectionObserver === 'undefined') return
    const visibleSet = new Map<string, number>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.assetId
          if (!id) continue
          if (entry.isIntersecting) visibleSet.set(id, entry.boundingClientRect.top)
          else visibleSet.delete(id)
        }
        let topId = ''
        let minTop = Number.POSITIVE_INFINITY
        for (const [id, top] of visibleSet) {
          if (top < minTop) {
            minTop = top
            topId = id
          }
        }
        if (topId) setActiveScrollItemId(topId)
      },
      { root, threshold: 0.2 },
    )
    const cards = root.querySelectorAll('[data-asset-id]')
    cards.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [visibleAssets, setActiveScrollItemId])

  const missingAssetIds = React.useMemo(
    () => assets.filter((item) => item.status === 'pending').map((item) => item.id),
    [assets],
  )

  const markBusy = (id: string, busy: boolean) => {
    setBusyAssetIds((prev) => {
      const next = new Set(prev)
      if (busy) next.add(id)
      else next.delete(id)
      return next
    })
  }

  // 自动后台抢救未存本机的外链资产图（中转站偶发断流导致未落盘时，进入资产页再自动补存一次）
  React.useEffect(() => {
    const externalPending = assets.filter((item) => {
      if (item.status !== 'ready' || !item.imageUrl) return false
      if (isLocalAssetUrl(item.imageUrl)) return false
      const key = `${item.id}::${item.imageUrl}`
      return !autoMirroredKeysRef.current.has(key)
    })
    if (externalPending.length === 0) return
    let cancelled = false
    void (async () => {
      for (const item of externalPending) {
        if (cancelled || !item.imageUrl) break
        const key = `${item.id}::${item.imageUrl}`
        autoMirroredKeysRef.current.add(key)
        try {
          const saved = await persistExternalAssetToLocal(item.id, scope)
          if (saved && !cancelled) {
            setBrokenImageKeys((prev) => {
              if (!prev.has(key)) return prev
              const next = new Set(prev)
              next.delete(key)
              return next
            })
          }
        } catch {
          // 自动补存失败时卡片将保留「外链 · 存本机」提示，由用户按需重试或重生成
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [assets, scope])

  const handleMirrorExternalToLocal = async (asset: StudioAssetCard) => {
    if (!asset.imageUrl || busyAssetIds.has(asset.id)) return
    const key = `${asset.id}::${asset.imageUrl}`
    markBusy(asset.id, true)
    try {
      const saved = await persistExternalAssetToLocal(asset.id, scope)
      setBrokenImageKeys((prev) => {
        const next = new Set(prev)
        next.delete(key)
        return next
      })
      setImageReloadNonce((prev) => ({ ...prev, [asset.id]: (prev[asset.id] ?? 0) + 1 }))
      if (saved) {
        onNotify(`「${asset.name}」已永久转存到本机素材库`, 'success')
      } else {
        onNotify(`已尝试重新加载「${asset.name}」`, 'info')
      }
    } catch (cause: unknown) {
      setBrokenImageKeys((prev) => new Set(prev).add(key))
      onNotify(
        cause instanceof Error
          ? `「${asset.name}」转存失败：${cause.message}（若中转站外链已失效，请点重新生成）`
          : `「${asset.name}」外链拉取失败，建议重新生成`,
        'warn',
      )
    } finally {
      markBusy(asset.id, false)
    }
  }

  const handleDownloadAsset = async (asset: StudioAssetCard) => {
    if (!asset.imageUrl) return
    try {
      const filename = await downloadStudioImage(asset.imageUrl, asset.name)
      onNotify(`已按名称另存副本「${filename}」`, 'success')
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : `「${asset.name}」另存副本失败`, 'warn')
    }
  }

  const handleRevealAssetFile = async (asset: StudioAssetCard) => {
    if (!asset.imageUrl) return
    try {
      let targetUrl = asset.imageUrl
      if (!isLocalAssetUrl(targetUrl)) {
        markBusy(asset.id, true)
        try {
          const saved = await persistExternalAssetToLocal(asset.id, scope)
          if (saved) {
            const latestNode = useRFStore.getState().nodes.find((n) => n.id === asset.id)
            const latestUrl = (latestNode?.data as Record<string, unknown> | undefined)?.imageUrl
            if (typeof latestUrl === 'string' && latestUrl.trim()) targetUrl = latestUrl.trim()
          }
        } finally {
          markBusy(asset.id, false)
        }
      }
      const res = await revealLocalMediaFile(targetUrl)
      if (res.status === 'revealed' || res.status === 'opened-folder') {
        onNotify(res.message, 'success')
      } else {
        onNotify(res.message, 'warn')
      }
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : `打开「${asset.name}」存放位置失败`, 'warn')
    }
  }

  const [stages, setStages] = React.useState(() => new Map<string,string>())
  function reportStage(id:string,label:string){
    setStages(old=>{
      if((old.get(id)??'')===label)return old
      const next=new Map(old)
      if(label)next.set(id,label)
      else next.delete(id)
      return next
    })
  }
  useOrbitReport(assets.filter(a => a.status === 'generating' || stages.has(a.id) || recoveringAssetIds.has(a.id))
    .map(a => {
      const label=recoveringAssetIds.has(a.id)?'取回图片':stages.get(a.id)??'生成图片'
      const stage=label==='生成图片'&&a.imageTaskId&&a.status==='generating'?'等待出图':label
      return { kind:'image' as const, id:a.id, label:stage, stage }
    }))

  const handleGenerateOne = async (asset: StudioAssetCard) => {
    if (busyAssetIds.has(asset.id) || asset.status === 'generating') return
    if (!asset.prompt.trim()) {
      onNotify(`「${asset.name}」提示词为空，请先点击提示词框填写描述`, 'warn')
      return
    }
    const imageKey = asset.imageUrl ? `${asset.id}::${asset.imageUrl}` : ''
    const discardCurrentImageUrl =
      asset.imageUrl && (brokenImageKeys.has(imageKey) || !isLocalAssetUrl(asset.imageUrl))
        ? asset.imageUrl
        : undefined
    reportStage(asset.id,'准备生图')
    markBusy(asset.id, true)
    try {
      const targetModel = resolveCardImageModel(asset)
      const receipt = await generateStudioAsset(asset.id, scope, {
        onStage: reportStage,
        ...(targetModel?.modelKey ? { modelKey: targetModel.modelKey } : {}),
        ...(targetModel?.label ? { modelLabel: targetModel.label } : {}),
        ratio: asset.ratio,
        ...(discardCurrentImageUrl ? { discardCurrentImageUrl } : {}),
      })
      if (imageKey) {
        setBrokenImageKeys((prev) => {
          if (!prev.has(imageKey)) return prev
          const next = new Set(prev)
          next.delete(imageKey)
          return next
        })
      }
      if (receipt.canceled) return
      if (receipt.warning) {
        onNotify(`「${asset.name}」${receipt.warning}`, 'warn')
      } else {
        onNotify(`「${asset.name}」生图任务已完成并保存到本机`, 'success')
      }
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : `「${asset.name}」生图失败`, 'warn')
    } finally {
      reportStage(asset.id,'')
      markBusy(asset.id, false)
    }
  }

  const handleRecoverAsset = async (asset: StudioAssetCard) => {
    if (recoveringAssetIds.has(asset.id)) return
    setRecoveringAssetIds((prev) => new Set(prev).add(asset.id))
    try {
      const res = await recoverStudioAssetTask(asset.id, scope)
      if (res.outcome === 'succeeded') {
        markBusy(asset.id, false)
        onNotify(
          res.localSaved
            ? `「${asset.name}」已成功取回生成结果并保存到本机`
            : `「${asset.name}」已成功取回生成结果`,
          'success',
        )
      } else if (res.outcome === 'failed') {
        markBusy(asset.id, false)
        onNotify(`「${asset.name}」取回结果：任务已失败（${res.message}）`, 'warn')
      } else if (res.outcome === 'no_task') {
        onNotify(res.message, 'warn')
      } else {
        onNotify(`「${asset.name}」云端仍在处理中，系统会持续自动取回；若超时可直接点取消`, 'info')
      }
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? `取回失败：${cause.message}` : `「${asset.name}」取回结果失败`, 'warn')
    } finally {
      setRecoveringAssetIds((prev) => {
        const next = new Set(prev)
        next.delete(asset.id)
        return next
      })
    }
  }

  const handleCancelAsset = async (asset: StudioAssetCard) => {
    try {
      await cancelStudioAssetGeneration(asset.id, scope)
      markBusy(asset.id, false)
      onNotify(`已取消「${asset.name}」当前生图状态，可直接重新生成`, 'info')
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : `取消「${asset.name}」失败`, 'warn')
    }
  }

  const handleBatchGenerateMissing = async () => {
    if (batchProgress || missingAssetIds.length === 0) return
    setBatchProgress({ done: 0, total: missingAssetIds.length })
    try {
      const assetById = new Map(assets.map((item) => [item.id, item]))
      const receipt = await batchGenerateStudioAssets(missingAssetIds, scope, {
        concurrency: batchConcurrency,
        onStage: reportStage,
        ...(activeImageModel?.modelKey ? { modelKey: activeImageModel.modelKey } : {}),
        ...(activeImageModel?.label ? { modelLabel: activeImageModel.label } : {}),
        resolveModelForNode: (nodeId) => {
          const item = assetById.get(nodeId)
          if (!item) return activeImageModel ? { modelKey: activeImageModel.modelKey, modelLabel: activeImageModel.label } : null
          const resolved = resolveCardImageModel(item)
          return resolved ? { modelKey: resolved.modelKey, modelLabel: resolved.label } : null
        },
        onProgress: (done, total) => setBatchProgress({ done, total }),
      })
      if (receipt.failed === 0) {
        onNotify(`批量生图完成：共 ${receipt.succeeded} 张资产全部出图`, 'success')
      } else {
        onNotify(
          `批量生图结束：成功 ${receipt.succeeded} 张，失败 ${receipt.failed} 张（${receipt.errors[0] || '请查看卡片报错'}）`,
          'warn',
        )
      }
    } finally {
      setBatchProgress(null)
    }
  }

  const handleUploadLocalFile = async (files: FileList | null) => {
    const file = files?.[0]
    const target = uploadTargetRef.current
    if (!file || !target) return
    markBusy(target.id, true)
    try {
      await uploadLocalFileToAsset(target.id, file, target.name, scope)
      onNotify(`已上传本地图片并替换「${target.name}」`, 'success')
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '上传本地图片失败', 'warn')
    } finally {
      markBusy(target.id, false)
      uploadTargetRef.current = null
      if (uploadInputRef.current) uploadInputRef.current.value = ''
    }
  }

  const handleUploadLocalReference = async (files: FileList | null) => {
    const file = files?.[0]
    const target = refUploadTargetRef.current
    if (!file || !target) return
    markBusy(target.id, true)
    try {
      await uploadLocalReferenceToAsset(target.id, file, target.name, scope)
      onNotify(`已为「${target.name}」挂载 1 张本地参考图，点击重新生成将走图生图`, 'success')
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '挂载参考图失败', 'warn')
    } finally {
      markBusy(target.id, false)
      refUploadTargetRef.current = null
      if (refUploadInputRef.current) refUploadInputRef.current.value = ''
    }
  }

  const handleToggleAssetReferenceUrl = async (targetAsset: StudioAssetCard, imageUrl: string) => {
    if (!imageUrl) return
    const exists = targetAsset.referenceImages.includes(imageUrl)
    try {
      if (exists) {
        await removeReferenceUrlFromAsset(targetAsset.id, imageUrl, scope)
      } else {
        await addReferenceUrlToAsset(targetAsset.id, imageUrl, scope)
      }
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '更新参考图失败', 'warn')
    }
  }

  const handleReuseProjectAsset = async (
    targetAsset: StudioAssetCard,
    candidate: ProjectAssetCandidate,
  ) => {
    markBusy(targetAsset.id, true)
    try {
      await applyReusedProjectAssetToNode(
        targetAsset.id,
        {
          imageUrl: candidate.imageUrl,
          sourceId: candidate.sourceId,
          canvasName: candidate.canvasName,
          fromOtherEpisode: candidate.fromOtherEpisode,
        },
        scope,
      )
      onNotify(
        `已为「${targetAsset.name}」套用${candidate.fromOtherEpisode ? `「${candidate.canvasName}」` : '本集'}的「${candidate.name}」成品图`,
        'success',
      )
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '复用项目资产失败', 'warn')
    } finally {
      markBusy(targetAsset.id, false)
    }
  }

  const handleImportProjectAssets = async (sources: ProProjectAsset[]) => {
    try {
      const result = await importProjectAssetsToCurrentEpisode(sources, scope)
      if (result.imported > 0) {
        onNotify(
          `已从同项目其他分集导入 ${result.imported} 项资产到本集${result.skipped > 0 ? `（跳过 ${result.skipped} 项重复）` : ''}`,
          'success',
        )
      } else {
        onNotify('所选资产已在本集中存在，未重复导入', 'info')
      }
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '导入其他分集资产失败', 'warn')
    }
  }

  const pickerTargetAsset = React.useMemo(
    () =>
      assetPickerState?.targetAssetId
        ? assets.find((item) => item.id === assetPickerState.targetAssetId) ?? null
        : null,
    [assets, assetPickerState],
  )

  const handleSwitchHistory = async (asset: StudioAssetCard, delta: number) => {
    if (asset.historyUrls.length <= 1) return
    const currentIdx = Math.max(0, asset.historyUrls.indexOf(asset.imageUrl ?? ''))
    const nextIdx = (currentIdx + delta + asset.historyUrls.length) % asset.historyUrls.length
    const nextUrl = asset.historyUrls[nextIdx]
    if (!nextUrl) return
    await applyHostedImageToAssetNode(asset.id, { url: nextUrl }, scope)
  }

  const handleCreateAsset = async () => {
    if (!newName.trim()) {
      onNotify('请填写资产名称', 'warn')
      return
    }
    try {
      await createStudioAssetNode(
        {
          name: newName,
          type: newType,
          ratio: newRatio,
          prompt: newPrompt,
          ...(activeImageModel?.modelKey ? { modelKey: activeImageModel.modelKey } : {}),
          ...(activeImageModel?.label ? { modelLabel: activeImageModel.label } : {}),
        },
        scope,
      )
      setNewName('')
      setNewPrompt('')
      setCreateOpen(false)
      onNotify(`已新建资产「${newName.trim()}」`, 'success')
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '新建资产失败', 'warn')
    }
  }

  return (
    <div className="jls-stage" style={{ position: 'relative' }}>
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: 'none' }}
        onChange={(event) => void handleUploadLocalFile(event.currentTarget.files)}
      />
      <input
        ref={refUploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: 'none' }}
        onChange={(event) => void handleUploadLocalReference(event.currentTarget.files)}
      />

      {/* 顶部操作条 */}
      <div className="jls-stage-header">
        <div className="jls-toolbar-group">
          <NeonJellyViolet size={22} />
          <span className="jls-text-lg">资产生图</span>
          <span className="jls-dot-badge">
            <span className="jls-dot" data-tone={stats.missingAssets === 0 && stats.totalAssets > 0 ? 'done' : 'amber'} />
            <span>
              {stats.readyAssets}/{stats.totalAssets} 已就绪
            </span>
          </span>
        </div>

        <div className="jls-toolbar-group">
          {/* 按状态筛选（与左栏角色/场景/道具分类互补不重复） */}
          <div className="jls-seg-track" role="tablist" aria-label="按状态筛选资产">
            {(
              [
                { key: 'all', label: `全部 (${assets.length})` },
                { key: 'missing', label: `缺图 (${stats.missingAssets})` },
                { key: 'ready', label: `已就绪 (${stats.readyAssets})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.key}
                className="jls-seg-tab"
                data-active={statusFilter === tab.key}
                onClick={() => setStatusFilter(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {imageModelOptions.length === 0 && (
            <button type="button" className="jls-btn-ghost" data-compact="true" onClick={onOpenModelSettings}>
              <IconPlus size={14} />
              <span>配置生图 API</span>
            </button>
          )}

          <button
            type="button"
            className="jls-btn-ghost"
            data-compact="true"
            title="从同项目其他分集挑选已定版的角色 / 场景 / 道具同步到本集"
            onClick={() => setAssetPickerState({ mode: 'import', targetAssetId: null })}
          >
            <IconDownload size={14} />
            <span>从其他分集导入</span>
          </button>

          <button type="button" className="jls-btn-ghost" data-compact="true" onClick={() => setCreateOpen(true)}>
            <IconPlus size={14} />
            <span>新建资产</span>
          </button>

          <button
            type="button"
            className={visibleAssets.length > 0 && stats.missingAssets === 0 ? 'jls-btn-primary' : 'jls-btn-ghost'}
            onClick={() => onGoStep(3)}
          >
            <span>进入分镜制作 ({stats.totalShots}镜)</span>
            <IconArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* 资产卡片网格（底部预留灵动岛安全留白） */}
      <div ref={gridScrollRef} className="jls-scroll" style={{ flex: 1, padding: '16px 16px 88px' }}>
        {visibleAssets.length === 0 ? (
          <div className="jls-empty-stage">
            <NeonJellyViolet size={42} className="jls-jelly-float" />
            <div className="jls-text-lg">当前分类下还没有资产卡片</div>
            <div className="jls-text-sm jls-muted">
              可以在步骤 1 让小M 拆解剧本，或点击「新建资产」手动添加角色 / 场景 / 道具。
            </div>
            <div className="jls-toolbar-group">
              <button
                type="button"
                className="jls-btn-ghost"
                onClick={() => setAssetPickerState({ mode: 'import', targetAssetId: null })}
              >
                <IconDownload size={14} />
                <span>从其他分集导入</span>
              </button>
              <button type="button" className="jls-btn-ghost" onClick={() => setCreateOpen(true)}>
                <IconPlus size={14} />
                <span>手动新建资产</span>
              </button>
              <button type="button" className="jls-btn-primary" onClick={() => onGoStep(1)}>
                <span>回到剧本台</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="jls-assets-grid">
            {visibleAssets.map((asset) => {
              const isBusy = asset.status === 'generating' || busyAssetIds.has(asset.id)
              const isReady = asset.status === 'ready' && Boolean(asset.imageUrl)
              const hasRealError = Boolean(!isReady && !isBusy && asset.error)
              const isHighlighted = highlightedAssetId === asset.id
              const historyIndex = Math.max(0, asset.historyUrls.indexOf(asset.imageUrl ?? ''))
              const isExternalUrl = Boolean(asset.imageUrl && !isLocalAssetUrl(asset.imageUrl))
              const imageKey = asset.imageUrl ? `${asset.id}::${asset.imageUrl}` : ''
              const isImageBroken = Boolean(imageKey && brokenImageKeys.has(imageKey))
              const reloadNonce = imageReloadNonce[asset.id] ?? 0
              const displayImageUrl =
                asset.imageUrl && reloadNonce > 0 && !asset.imageUrl.startsWith('data:')
                  ? `${asset.imageUrl}${asset.imageUrl.includes('?') ? '&' : '?'}_r=${reloadNonce}`
                  : asset.imageUrl
              return (
                <div
                  key={asset.id}
                  id={`jls-asset-${asset.id}`}
                  data-asset-id={asset.id}
                  data-jls-failed={!isBusy && asset.error ? asset.id : undefined}
                  data-jls-result={isReady && !isBusy && !asset.error ? asset.id : undefined}
                  data-generating={isBusy ? 'true' : undefined}
                  className="jls-card jls-asset-card"
                  style={{
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    borderColor: isHighlighted
                      ? 'var(--jls-accent)'
                      : hasRealError || isImageBroken
                        ? 'color-mix(in srgb, var(--jls-fail) 55%, transparent)'
                        : undefined,
                    boxShadow: isHighlighted ? '0 0 0 2px var(--jls-accent-soft)' : undefined,
                  }}
                >
                  {/* 画面预览区（深色模式带 --jls-media-mat 内衬与温和降亮，hover 恢复原亮度） */}
                  <div className="jls-asset-media" data-generating={isBusy ? 'true' : undefined}>
                    {isBusy ? (
                      <div className="jls-asset-aurora" role="status" aria-live="polite" aria-label={`正在生成 ${asset.name} 资产图`}>
                        <span className="jls-asset-aurora-dots" aria-hidden="true" />
                        <span className="jls-asset-aurora-pill">
                          <NeonJellyViolet size={20} className="jls-jelly-float" />
                          <span>生图中</span>
                        </span>
                        <span className="jls-asset-run-bar" aria-hidden="true">
                          <i />
                        </span>
                      </div>
                    ) : isReady && asset.imageUrl && isImageBroken ? (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 14, textAlign: 'center' }}>
                        <NeonJellyAlert size={30} />
                        <div className="jls-text-xs" style={{ color: 'var(--jls-amber)', fontWeight: 600 }}>
                          {isExternalUrl
                            ? '中转站外链已失效或断流（生图时未能存入本机）'
                            : '本机图片加载失败'}
                        </div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            className="jls-btn-ghost"
                            data-compact="true"
                            onClick={() =>
                              isExternalUrl
                                ? void handleMirrorExternalToLocal(asset)
                                : (() => {
                                    setBrokenImageKeys((prev) => {
                                      const next = new Set(prev)
                                      next.delete(imageKey)
                                      return next
                                    })
                                    setImageReloadNonce((prev) => ({ ...prev, [asset.id]: (prev[asset.id] ?? 0) + 1 }))
                                  })()
                            }
                          >
                            <IconRefresh size={13} />
                            <span>{isExternalUrl ? '重试存本机' : '重新加载'}</span>
                          </button>
                          <button
                            type="button"
                            className="jls-btn-ghost"
                            data-compact="true"
                            onClick={() => void handleGenerateOne(asset)}
                          >
                            <IconSparkles size={13} />
                            <span>重新生成</span>
                          </button>
                        </div>
                      </div>
                    ) : isReady && displayImageUrl ? (
                      <img
                        src={displayImageUrl}
                        alt={asset.name}
                        title="点击放大查看高清原图"
                        className="jls-asset-media-img"
                        onError={() => {
                          if (!imageKey) return
                          setBrokenImageKeys((prev) => {
                            if (prev.has(imageKey)) return prev
                            const next = new Set(prev)
                            next.add(imageKey)
                            return next
                          })
                        }}
                        onClick={() =>
                          setLightboxImage({
                            url: asset.imageUrl!,
                            title: asset.name,
                            subtitle: `${ASSET_TYPE_LABEL[asset.type]} · ${asset.ratio}`,
                          })
                        }
                      />
                    ) : hasRealError ? (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 12 }}>
                        <NeonJellyAlert size={32} />
                        <span className="jls-text-xs" style={{ color: 'var(--jls-fail)', fontWeight: 600, textAlign: 'center' }}>
                          生成失败：{asset.error?.slice(0, 40)}
                        </span>
                      </div>
                    ) : (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => void handleGenerateOne(asset)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            void handleGenerateOne(asset)
                          }
                        }}
                        title={`点击为「${asset.name}」生成参考图`}
                        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 16, cursor: 'pointer' }}
                      >
                        {asset.type === 'scene' ? (
                          <NeonJellyCyan size={32} />
                        ) : asset.type === 'prop' ? (
                          <NeonJellyBolt size={32} />
                        ) : (
                          <NeonJellyViolet size={32} />
                        )}
                        <span className="jls-text-sm jls-muted">点击生成{ASSET_TYPE_LABEL[asset.type]}图</span>
                      </div>
                    )}

                    {/* 左上角轻量标签 */}
                    <div style={{ position: 'absolute', top: 8, left: 8, zIndex: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="jls-media-pill">{ASSET_TYPE_LABEL[asset.type]}</span>
                      {asset.reused && (
                        <span className="jls-media-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <span className="jls-dot" data-tone="done" />
                          <span>跨集复用</span>
                        </span>
                      )}
                      {isReady && isExternalUrl && !isBusy && (
                        <button
                          type="button"
                          className="jls-media-pill"
                          title="该图目前仅保存在中转站临时链接中，点击转存到本机硬盘以免过期失效"
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleMirrorExternalToLocal(asset)
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            border: '1px solid color-mix(in srgb, var(--jls-amber) 48%, transparent)',
                            color: 'var(--jls-amber)',
                            cursor: 'pointer',
                          }}
                        >
                          <span className="jls-dot" data-tone="amber" />
                          <span>外链 · 存本机</span>
                        </button>
                      )}
                    </div>

                    {/* 右上角快捷画幅切换（与成片同款圆角浮层） */}
                    <div
                      className="jls-asset-ratio-wrap"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <StudioSelect
                        label={`${asset.name} 画幅`}
                        value={asset.ratio}
                        options={RATIO_SELECT_OPTIONS}
                        disabled={isBusy}
                        placement="auto"
                        align="end"
                        minMenuWidth={152}
                        triggerClassName="jls-asset-ratio-select jls-mono"
                        triggerTitle={`当前画幅 ${asset.ratio}，点击切换`}
                        onChange={(nextRatio) =>
                          void patchStudioAssetNode(asset.id, { aspect: nextRatio }, scope)
                        }
                      />
                    </div>

                    {/* 左下角：多版历史图切换 */}
                    {asset.historyUrls.length > 1 && !isBusy && (
                      <div
                        className="jls-media-pill"
                        style={{
                          position: 'absolute',
                          left: 8,
                          bottom: 8,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          borderRadius: 999,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => void handleSwitchHistory(asset, -1)}
                          style={{ background: 'none', border: 0, color: 'var(--jls-on-accent)', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                          title="上一版出图"
                        >
                          <IconChevronLeft size={12} />
                        </button>
                        <span className="jls-mono">
                          {historyIndex + 1}/{asset.historyUrls.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleSwitchHistory(asset, 1)}
                          style={{ background: 'none', border: 0, color: 'var(--jls-on-accent)', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                          title="下一版出图"
                        >
                          <IconChevronRight size={12} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 卡片信息 + 提示词预览 + 精简操作栏 */}
                  <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 9, flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      {renamingAssetId === asset.id ? (
                        <input
                          type="text"
                          className="jls-input"
                          autoFocus
                          value={renamingAssetName}
                          onChange={(e) => setRenamingAssetName(e.currentTarget.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              const nextName = renamingAssetName.trim()
                              setRenamingAssetId(null)
                              if (nextName && nextName !== asset.name) {
                                void patchStudioAssetNode(asset.id, { label: nextName }, scope).then(() =>
                                  onNotify(`已重命名资产为「${nextName}」`, 'success'),
                                )
                              }
                            } else if (e.key === 'Escape') {
                              setRenamingAssetId(null)
                            }
                          }}
                          onBlur={() => {
                            const nextName = renamingAssetName.trim()
                            setRenamingAssetId(null)
                            if (nextName && nextName !== asset.name) {
                              void patchStudioAssetNode(asset.id, { label: nextName }, scope).then(() =>
                                onNotify(`已重命名资产为「${nextName}」`, 'success'),
                              )
                            }
                          }}
                          style={{ flex: 1, height: 26, padding: '0 8px', fontSize: 'var(--jls-fs-md)' }}
                          aria-label="编辑资产名称"
                        />
                      ) : (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, flex: 1 }}>
                          <span className="jls-text-lg jls-truncate" title={asset.name}>
                            {asset.name}
                          </span>
                          <button
                            type="button"
                            className="jls-crumb-icon-act"
                            style={{ width: 20, height: 20, flexShrink: 0 }}
                            title="重命名此资产（同步更新所有分镜发给豆包的图片名称）"
                            aria-label={`重命名 ${asset.name}`}
                            onClick={() => {
                              setRenamingAssetId(asset.id)
                              setRenamingAssetName(asset.name)
                            }}
                          >
                            <IconPencil size={12} />
                          </button>
                        </div>
                      )}
                    </div>

                    <div
                      role="button"
                      tabIndex={0}
                      className="jls-prompt-preview"
                      onClick={() =>
                        onOpenPromptEditor({
                          nodeId: asset.id,
                          kind: 'asset',
                          assetType: asset.type,
                          title: asset.name,
                          prompt: asset.prompt,
                          previewImageUrl: asset.imageUrl,
                          referenceImages: asset.referenceImages,
                        })
                      }
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          onOpenPromptEditor({
                            nodeId: asset.id,
                            kind: 'asset',
                            assetType: asset.type,
                            title: asset.name,
                            prompt: asset.prompt,
                            previewImageUrl: asset.imageUrl,
                            referenceImages: asset.referenceImages,
                          })
                        }
                      }}
                    >
                      <div className="jls-text-xs jls-muted" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <span>提示词（{asset.prompt.length} 字）</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: 'var(--jls-ink-2)' }}>
                          <IconArrowsMaximize size={12} />
                          <span>放大编辑</span>
                        </span>
                      </div>
                      <div
                        className="jls-text-sm"
                        style={{
                          lineHeight: 1.52,
                          color: 'var(--jls-ink-2)',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          minHeight: 34,
                        }}
                      >
                        {asset.prompt || '（暂无提示词，点击编写）'}
                      </div>
                    </div>

                    {/* 已挂载参考图缩略条（仅在存在时占位） */}
                    {asset.referenceImages.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap' }}>
                        {asset.referenceImages.map((refUrl, idx) => (
                          <div
                            key={refUrl}
                            style={{
                              position: 'relative',
                              width: 34,
                              height: 34,
                              borderRadius: 7,
                              overflow: 'hidden',
                              border: '1px solid var(--jls-hair-strong)',
                              background: 'var(--jls-inset)',
                              flexShrink: 0,
                            }}
                          >
                            <img
                              src={refUrl}
                              alt={`参考图${idx + 1}`}
                              title={`参考图 ${idx + 1}（点击查看大图）`}
                              onClick={() =>
                                setLightboxImage({
                                  url: refUrl,
                                  title: `${asset.name} · 参考图 ${idx + 1}`,
                                })
                              }
                              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', cursor: 'zoom-in' }}
                            />
                            <button
                              type="button"
                              title="移除此参考图"
                              disabled={isBusy}
                              onClick={() => void removeReferenceUrlFromAsset(asset.id, refUrl, scope)}
                              style={{
                                position: 'absolute',
                                top: 1,
                                right: 1,
                                width: 14,
                                height: 14,
                                borderRadius: 999,
                                border: 0,
                                padding: 0,
                                background: 'color-mix(in srgb, var(--jls-canvas) 84%, transparent)',
                                color: 'var(--jls-ink)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                              }}
                            >
                              <IconX size={10} />
                            </button>
                          </div>
                        ))}
                        {asset.referenceImages.length < MAX_ASSET_REFERENCE_IMAGES && (
                          <button
                            type="button"
                            className="jls-card-icon-btn"
                            style={{ width: 34, height: 34 }}
                            title="继续添加生图参考图（垫图）"
                            disabled={isBusy}
                            onClick={() => setAssetPickerState({ mode: 'reference', targetAssetId: asset.id })}
                          >
                            <IconPlus size={14} />
                          </button>
                        )}
                      </div>
                    )}

                    {/* 底部操作栏：左侧工具（打开位置 + ⋯ + 垫图标记）｜右侧出图区（单卡模型选择 + 重新生成） */}
                    <div className="jls-asset-card-footer">
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                        {isReady && asset.imageUrl && !isImageBroken && (
                          <button
                            type="button"
                            className="jls-btn-icon"
                            data-size="sm"
                            disabled={isBusy}
                            title={`打开「${asset.name}」存放位置（零复制高亮定位）`}
                            aria-label={`打开 ${asset.name} 存放位置`}
                            onClick={() => void handleRevealAssetFile(asset)}
                          >
                            <IconFolderOpen size={14} />
                          </button>
                        )}

                        <Popover
                          opened={cardMenuAssetId === asset.id}
                          onChange={(next) => setCardMenuAssetId(next ? asset.id : null)}
                          position="top-start"
                          shadow="md"
                          width={248}
                          withinPortal
                        >
                          <Popover.Target>
                            <button
                              type="button"
                              className="jls-btn-icon"
                              data-size="sm"
                              disabled={isBusy}
                              title="更多资产操作（复用成品、本地上传成品、生图参考垫图、切分裁剪）"
                              aria-label={`${asset.name} 更多操作`}
                              onClick={() =>
                                setCardMenuAssetId((prev) => (prev === asset.id ? null : asset.id))
                              }
                            >
                              <IconDots size={15} />
                            </button>
                          </Popover.Target>
                          <Popover.Dropdown p={6}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <div className="jls-pop-group-label">直接定版（不消耗生图）</div>
                              <button
                                type="button"
                                className="jls-pop-item jls-pop-item-rich"
                                onClick={() => {
                                  setCardMenuAssetId(null)
                                  setAssetPickerState({ mode: 'reuse', targetAssetId: asset.id })
                                }}
                              >
                                <div className="jls-pop-item-stack">
                                  <span className="jls-pop-item-title">
                                    <IconCopy size={14} />
                                    <span>复用项目已有资产</span>
                                  </span>
                                  <span className="jls-pop-item-desc">直接沿用其他分集或本集定版成品图</span>
                                </div>
                              </button>
                              <button
                                type="button"
                                className="jls-pop-item jls-pop-item-rich"
                                onClick={() => {
                                  setCardMenuAssetId(null)
                                  uploadTargetRef.current = asset
                                  uploadInputRef.current?.click()
                                }}
                              >
                                <div className="jls-pop-item-stack">
                                  <span className="jls-pop-item-title">
                                    <IconUpload size={14} />
                                    <span>上传本地图作成品</span>
                                  </span>
                                  <span className="jls-pop-item-desc">不生图，直接上传或替换当前成品图</span>
                                </div>
                              </button>

                              <div className="jls-pop-divider" />
                              <div className="jls-pop-group-label">生图参考（垫图，供模型参考）</div>
                              <button
                                type="button"
                                className="jls-pop-item jls-pop-item-rich"
                                onClick={() => {
                                  setCardMenuAssetId(null)
                                  setAssetPickerState({ mode: 'reference', targetAssetId: asset.id })
                                }}
                              >
                                <div className="jls-pop-item-stack">
                                  <span className="jls-pop-item-title">
                                    <IconPhotoPlus size={14} />
                                    <span>从项目资产选参考图</span>
                                  </span>
                                  <span className="jls-pop-item-desc">选其他分集或本集图给生图模型参考</span>
                                </div>
                              </button>
                              <button
                                type="button"
                                className="jls-pop-item jls-pop-item-rich"
                                onClick={() => {
                                  setCardMenuAssetId(null)
                                  refUploadTargetRef.current = asset
                                  refUploadInputRef.current?.click()
                                }}
                              >
                                <div className="jls-pop-item-stack">
                                  <span className="jls-pop-item-title">
                                    <IconUpload size={14} />
                                    <span>上传本地图作参考图</span>
                                  </span>
                                  <span className="jls-pop-item-desc">传本地图给模型做垫图，不替换成品</span>
                                </div>
                              </button>

                              <div className="jls-pop-divider" />
                              <div className="jls-pop-group-label">文件与编辑</div>
                              <button
                                type="button"
                                className="jls-pop-item"
                                disabled={!isReady || !asset.imageUrl || isImageBroken}
                                onClick={() => {
                                  setCardMenuAssetId(null)
                                  void handleRevealAssetFile(asset)
                                }}
                              >
                                <span className="jls-pop-item-title">
                                  <IconFolderOpen size={14} />
                                  <span>打开所在位置</span>
                                </span>
                              </button>
                              <button
                                type="button"
                                className="jls-pop-item"
                                disabled={!isReady || !asset.imageUrl || isImageBroken}
                                onClick={() => {
                                  setCardMenuAssetId(null)
                                  void handleDownloadAsset(asset)
                                }}
                              >
                                <span className="jls-pop-item-title">
                                  <IconDownload size={14} />
                                  <span>按名称另存副本</span>
                                </span>
                              </button>
                              <button
                                type="button"
                                className="jls-pop-item"
                                disabled={!isReady}
                                onClick={() => {
                                  setCardMenuAssetId(null)
                                  setSliceTarget(asset)
                                }}
                              >
                                <span className="jls-pop-item-title">
                                  <IconLayoutGrid size={14} />
                                  <span>宫格切分</span>
                                </span>
                              </button>
                              <button
                                type="button"
                                className="jls-pop-item"
                                disabled={!isReady}
                                onClick={() => {
                                  setCardMenuAssetId(null)
                                  setCropTarget(asset)
                                }}
                              >
                                <span className="jls-pop-item-title">
                                  <IconCrop size={14} />
                                  <span>裁剪 / 镜像</span>
                                </span>
                              </button>
                            </div>
                          </Popover.Dropdown>
                        </Popover>

                        {asset.referenceImages.length > 0 && (
                          <span className="jls-dot-badge" title={`已挂载 ${asset.referenceImages.length} 张参考垫图`}>
                            <span className="jls-dot" data-tone="accent" />
                            <span>垫图 {asset.referenceImages.length}</span>
                          </span>
                        )}
                      </div>

                      <div className="jls-asset-card-gen-group">
                        {imageModelOptions.length > 0 && (
                          <StudioSelect
                            label={`${asset.name} 生图模型`}
                            value={asset.modelOverrideKey || ''}
                            options={cardModelSelectOptions}
                            disabled={isBusy}
                            placement="auto"
                            align="end"
                            minMenuWidth={256}
                            triggerClassName="jls-asset-card-model-select"
                            dataOverridden={Boolean(asset.modelOverrideKey)}
                            triggerTitle={
                              asset.modelOverrideKey
                                ? `本卡单独指定模型：${resolveCardImageModel(asset)?.label || asset.modelOverrideKey}`
                                : `跟随全局默认模型：${activeImageModel?.label || '未选择'}（点击可为此卡单独切换）`
                            }
                            onChange={(nextKey) => void handleChangeCardModel(asset, nextKey)}
                          />
                        )}

                        {isBusy ? (
                          <div className="jls-asset-busy-btns">
                            {asset.imageTaskId && (
                              <button
                                type="button"
                                className="jls-card-send-btn"
                                disabled={recoveringAssetIds.has(asset.id)}
                                title="向云端再取回一次当前任务结果"
                                onClick={() => void handleRecoverAsset(asset)}
                              >
                                <IconRefresh
                                  size={13}
                                  className={recoveringAssetIds.has(asset.id) ? 'jls-spin jls-send-icon' : 'jls-send-icon'}
                                />
                                <span>{recoveringAssetIds.has(asset.id) ? '取回中' : '取回'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="jls-card-cancel-btn"
                              title="取消当前生成并解锁卡片"
                              onClick={() => void handleCancelAsset(asset)}
                            >
                              <IconX size={13} />
                              <span>取消</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="jls-card-send-btn"
                            data-error={hasRealError}
                            onClick={() => void handleGenerateOne(asset)}
                          >
                            <IconRefresh size={14} className="jls-send-icon" />
                            <span>
                              {hasRealError
                                ? '重试生成'
                                : isReady
                                  ? '重新生成'
                                  : '开始生成'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* 底部居中紧凑灵动岛：全局默认生图模型 + 并发步进 + 一键补全（不随左栏折叠消失） */}
      <div className="jls-assets-dock-wrap" aria-label="资产生图全局控制栏">
        <div className="jls-assets-dock">
          {imageModelOptions.length > 0 ? (
            <div
              className="jls-assets-dock-model"
              title={activeImageModel ? `全局默认生图模型：${activeImageModel.label}` : '选择全局默认生图模型'}
            >
              <IconPhoto size={14} className="jls-assets-dock-icon" />
              <span className="jls-assets-dock-label">生图模型</span>
              <StudioSelect
                label="选择资产默认生图模型"
                value={selectedModelKey}
                options={globalModelSelectOptions}
                placement="above"
                align="start"
                minMenuWidth={268}
                triggerClassName="jls-assets-dock-select"
                triggerTitle={activeImageModel ? `全局默认生图模型：${activeImageModel.label}` : '选择全局默认生图模型'}
                onChange={(nextKey) => setSelectedModelKey(nextKey)}
              />
            </div>
          ) : (
            <button type="button" className="jls-assets-dock-empty-btn" onClick={onOpenModelSettings}>
              <IconPlus size={13} />
              <span>添加生图模型</span>
            </button>
          )}

          <span className="jls-assets-dock-sep" aria-hidden="true" />

          <div className="jls-assets-dock-concurrency" aria-label="批量生图并发数">
            <span className="jls-assets-dock-label">并发</span>
            <button
              type="button"
              className="jls-assets-dock-step"
              aria-label="减少并发数"
              disabled={batchConcurrency <= 1 || Boolean(batchProgress)}
              onClick={() => setBatchConcurrency(Math.max(1, batchConcurrency - 1))}
            >
              <IconMinus size={12} />
            </button>
            <span className="jls-assets-dock-count jls-mono">{batchConcurrency}</span>
            <button
              type="button"
              className="jls-assets-dock-step"
              aria-label="增加并发数"
              disabled={batchConcurrency >= 6 || Boolean(batchProgress)}
              onClick={() => setBatchConcurrency(Math.min(6, batchConcurrency + 1))}
            >
              <IconPlus size={12} />
            </button>
          </div>

          <span className="jls-assets-dock-sep" aria-hidden="true" />

          <button
            type="button"
            className="jls-assets-dock-cta"
            data-ready={missingAssetIds.length > 0 || Boolean(batchProgress) ? 'true' : 'false'}
            disabled={Boolean(batchProgress) || missingAssetIds.length === 0}
            onClick={() => void handleBatchGenerateMissing()}
          >
            {batchProgress ? (
              <>
                <IconLoader2 size={14} className="jls-spin" />
                <span>
                  生图中 {batchProgress.done}/{batchProgress.total}
                </span>
              </>
            ) : missingAssetIds.length > 0 ? (
              <>
                <IconSparkles size={14} />
                <span>一键补全 ({missingAssetIds.length})</span>
              </>
            ) : (
              <>
                <IconCheck size={14} />
                <span>全部已就绪</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 弹窗：宫格切分 */}
      <StudioGridSliceModal
        asset={sliceTarget}
        scope={scope}
        onClose={() => setSliceTarget(null)}
        onCompleted={(msg) => onNotify(msg, 'success')}
      />

      {/* 弹窗：自由裁剪与镜像 */}
      <StudioCropMirrorModal
        asset={cropTarget}
        scope={scope}
        onClose={() => setCropTarget(null)}
        onCompleted={(msg) => onNotify(msg, 'success')}
      />

      {/* 弹窗：手动新建资产卡片 */}
      <Modal
        opened={createOpen}
        onClose={() => setCreateOpen(false)}
        title="新建资产卡片"
        centered
        size="md"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <TextInput
            label="资产名称"
            placeholder="例如：玄阴长老、灵墟夜雨石阶、青铜剑匣"
            value={newName}
            onChange={(e) => setNewName(e.currentTarget.value)}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Select
              label="资产分类"
              value={newType}
              onChange={(val) => setNewType((val as StudioAssetType) || 'character')}
              data={[
                { value: 'character', label: '角色' },
                { value: 'scene', label: '场景' },
                { value: 'prop', label: '道具' },
              ]}
            />
            <Select
              label="画幅比例"
              value={newRatio}
              onChange={(val) => setNewRatio(val || '9:16')}
              data={RATIO_OPTIONS.map((r) => ({ value: r, label: r }))}
            />
          </div>
          <Textarea
            label="资产画面提示词"
            placeholder="描述外貌、服饰、构图、画风或三视图要求…"
            minRows={4}
            autosize
            value={newPrompt}
            onChange={(e) => setNewPrompt(e.currentTarget.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="jls-btn-ghost" onClick={() => setCreateOpen(false)}>
              取消
            </button>
            <button type="button" className="jls-btn-primary" onClick={() => void handleCreateAsset()}>
              添加到本集资产库
            </button>
          </div>
        </div>
      </Modal>

      {/* 弹窗：同项目跨分集资产导入 / 复用成品 / 选择生图参考图 */}
      <StudioProjectAssetPickerModal
        opened={Boolean(assetPickerState)}
        mode={assetPickerState?.mode ?? 'import'}
        scope={scope}
        currentAssets={assets}
        targetAsset={pickerTargetAsset}
        onClose={() => setAssetPickerState(null)}
        onImportSelected={handleImportProjectAssets}
        onReuseSelected={handleReuseProjectAsset}
        onToggleReference={handleToggleAssetReferenceUrl}
        onSwitchToLocalReferenceUpload={(target) => {
          refUploadTargetRef.current = target
          refUploadInputRef.current?.click()
        }}
      />

      {/* 无框大图预览：原图不受暗化内衬影响 */}
      <StudioImageLightbox image={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  )
}
