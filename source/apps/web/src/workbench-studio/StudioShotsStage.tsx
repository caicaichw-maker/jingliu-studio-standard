import { StudioShotBatchDialog } from './StudioShotBatchDialog'
import { ShotDoctor } from './ShotDoctor'
import { buildShotFix, saveBatch, type BatchUndo } from './studioShotBatch'
import { confirmStudioDelete } from './confirmStudioDelete'
import React from 'react'
import { Modal, Popover, Select, TextInput, Textarea } from '@mantine/core'
import {
  IconArrowBackUp,
  IconArrowDown,
  IconArrowLeft,
  IconArrowUp,
  IconArrowsMaximize,
  IconBolt,
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconChevronUp,
  IconDots,
  IconGripVertical,
  IconLayoutList,
  IconLayoutRows,
  IconPencil,
  IconPhotoPlus,
  IconPlus,
  IconRefresh,
  IconTrash,
  IconX,
} from '@tabler/icons-react'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import {
  groupShotsByScene,
  stripScenePrefixFromShotTitle,
  type StudioAssetCard,
  type StudioAssetType,
  type StudioEpisodeStats,
  type StudioShotRow,
} from './studioProjectData'
import { useStudioStore, type StudioPromptEditorTarget, type StudioStep } from './studioStore'
import {
  createStudioShotNode,
  deleteStudioShotNode,
  moveShotReferenceAsset,
  patchStudioShotNode,
  reorderShotReferenceAsset,
  reorderStudioShots,
  toggleShotReferenceAsset,
} from './studioShotActions'
import { generateStudioAsset } from './studioAssetActions'
import { StudioImageLightbox } from './StudioImageLightbox'
import { ShotReferenceCaptionsModal } from './ShotReferenceCaptionsModal'
import { NeonJellyAlert, NeonJellyCyan } from './StudioMascots'
import { useRFStore } from '../canvas/store'
import { readReferenceImageDescriptions } from '../canvas/nodes/taskNode/referenceImageDescriptions'
import {
  EMPTY_DIALOGUE_PLACEHOLDER,
  estimateDialogueSpeechStats,
  extractDialogueTextFromPrompt,
  parseDialogueText,
  syncDialogueIntoPrompt,
  type DialogueEntryKind,
} from './studioShotDialogue'

const DURATION_OPTIONS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const
const RATIO_OPTIONS = ['9:16', '16:9', '1:1', '4:3', '3:4'] as const
const ASSET_TYPE_LABEL: Record<StudioAssetType, string> = {
  character: '角色',
  scene: '场景',
  prop: '道具',
}

/** 将提示词中的【参考职责】【全局光影画风】【场景布局】等段落标签加粗高亮，提升长文扫读效率 */
function renderHighlightedPrompt(prompt: string): React.ReactNode {
  if (!prompt) return '（暂无视频提示词，点击编写）'
  const parts = prompt.split(/(【[^】\n]{1,18}】)/g)
  return parts.map((part, idx) =>
    /^【[^】\n]{1,18}】$/.test(part) ? (
      <strong key={idx} className="jls-prompt-tag">
        {part}
      </strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    ),
  )
}

type StudioShotsStageProps = {
  doctorRequest?: { text: string; id: string; index: number } | null
  clearDoctorRequest?: () => void
  scope: CreativeGuideScope | null
  batchHistory: BatchUndo[]
  setBatchHistory: React.Dispatch<React.SetStateAction<BatchUndo[]>>
  persist: () => Promise<number>
  shots: StudioShotRow[]
  assets: StudioAssetCard[]
  stats: StudioEpisodeStats
  onOpenPromptEditor: (target: StudioPromptEditorTarget) => void
  onGoStep: (step: StudioStep) => void
  onBackToProduction: () => void
  onNotify: (message: string, tone?: 'info' | 'success' | 'warn') => void
}

export function StudioShotsStage({
  doctorRequest,
  clearDoctorRequest,
  scope,
  batchHistory,
  setBatchHistory,
  persist,
  shots,
  assets,
  stats,
  onOpenPromptEditor,
  onGoStep,
  onBackToProduction,
  onNotify,
}: StudioShotsStageProps): JSX.Element {
  const [batchMode, setBatchMode] = React.useState(false)
  React.useEffect(() => {
    if (doctorRequest) setBatchMode(false)
  }, [doctorRequest])
  const [dialog, setDialog] = React.useState<'prompt' | 'refs' | null>(null)
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set())
  const [search, setSearch] = React.useState('')
  const [undoing, setUndoing] = React.useState(false)
  const batchScope = scope ? (scope.chapterId ? 'chapter:' + scope.chapterId : 'flow:' + scope.flowId) : ''
  const lastBatch = batchHistory[batchHistory.length - 1]
  const cancelBatch = () => {
    setSelected(new Set())
    setDialog(null)
    setBatchMode(false)
  }
  const undo = async () => {
    if (!lastBatch || undoing || batchScope !== lastBatch.scope) return
    setUndoing(true)
    try {
      await saveBatch(lastBatch, true, persist)
      setBatchHistory(history => history.slice(0, -1))
      onNotify('已撤销 ' + lastBatch.patches.length + ' 镜的' + lastBatch.label + '修改', 'success')
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '撤销失败，请重试。', 'warn')
    } finally {
      setUndoing(false)
    }
  }
  const density = useStudioStore((s) => s.shotsDensity)
  const setDensity = useStudioStore((s) => s.setShotsDensity)
  const onlyMissing = useStudioStore((s) => s.shotsOnlyMissing)
  const setOnlyMissing = useStudioStore((s) => s.setShotsOnlyMissing)
  const onlyEmptyDialogue = useStudioStore((s) => s.shotsOnlyEmptyDialogue)
  const setOnlyEmptyDialogue = useStudioStore((s) => s.setShotsOnlyEmptyDialogue)
  const scrollTarget = useStudioStore((s) => s.scrollTarget)
  const setActiveScrollItemId = useStudioStore((s) => s.setActiveScrollItemId)
  const focusedShotId = useStudioStore((s) => s.focusedShotId)
  const setFocusedShotId = useStudioStore((s) => s.setFocusedShotId)

  const listScrollRef = React.useRef<HTMLDivElement | null>(null)
  const lastHandledScrollSeqRef = React.useRef<number>(0)
  const [refPickerShotId, setRefPickerShotId] = React.useState<string | null>(null)
  const [captionEditor, setCaptionEditor] = React.useState<{
    shotId: string
    shotTitle: string
    focusKey?: string | null
  } | null>(null)
  const rawNodes = useRFStore((s) => s.nodes)
  const rawNodeById = React.useMemo(() => new Map(rawNodes.map((n) => [n.id, n])), [rawNodes])
  const [pickerFilter, setPickerFilter] = React.useState<'all' | StudioAssetType>('all')
  const [expandedPromptIds, setExpandedPromptIds] = React.useState<Set<string>>(() => new Set())
  const [expandedRefShotIds, setExpandedRefShotIds] = React.useState<Set<string>>(() => new Set())
  const [syncDisabledShotIds, setSyncDisabledShotIds] = React.useState<Set<string>>(() => new Set())
  const [dialogueDrafts, setDialogueDrafts] = React.useState<Record<string, string>>({})
  const [renamingShotId, setRenamingShotId] = React.useState<string | null>(null)
  const [renamingShotTitle, setRenamingShotTitle] = React.useState('')
  const [metaPopoverShotId, setMetaPopoverShotId] = React.useState<string | null>(null)
  const [menuShotId, setMenuShotId] = React.useState<string | null>(null)
  const [draggingShotId, setDraggingShotId] = React.useState<string | null>(null)
  const [dragOverShotId, setDragOverShotId] = React.useState<string | null>(null)
  const [draggingRef, setDraggingRef] = React.useState<{ shotId: string; refId: string } | null>(null)
  const [dragOverRef, setDragOverRef] = React.useState<{ shotId: string; refId: string } | null>(null)
  const [lightboxImage, setLightboxImage] = React.useState<{ url: string; title: string; subtitle?: string } | null>(null)
  const [generatingAssetIds, setGeneratingAssetIds] = React.useState<Set<string>>(() => new Set())
  const [createOpen, setCreateOpen] = React.useState(false)
  const [newTitle, setNewTitle] = React.useState('')
  const [newDuration, setNewDuration] = React.useState('5')
  const [newRatio, setNewRatio] = React.useState('9:16')
  const [newDialogue, setNewDialogue] = React.useState('')
  const [newPrompt, setNewPrompt] = React.useState('')

  const assetById = React.useMemo(() => new Map(assets.map((item) => [item.id, item])), [assets])
  const keyword = search.trim().toLowerCase()
  const visibleShots = React.useMemo(
    () =>
      shots.filter((s) => {
        if (keyword && ![s.title, s.sceneTitle, s.dialogue, s.prompt, '#' + String(s.index).padStart(2, '0'),
          ...s.refIds.map(id => assetById.get(id)?.name ?? '')].some(value => value.toLowerCase().includes(keyword))) return false
        if (onlyMissing && s.missingRefNames.length === 0) return false
        if (onlyEmptyDialogue && s.dialogue.trim() && s.dialogue !== '（无独立台词摘要）') return false
        return true
      }),
    [onlyMissing, onlyEmptyDialogue, shots, keyword, assetById],
  )
  const selectedIds = visibleShots.filter(s => selected.has(s.id)).map(s => s.id)
  const toggleGroup = (rows: StudioShotRow[]) => {
    const all = rows.every(row => selected.has(row.id))
    setSelected(prev => {
      const next = new Set(prev)
      for (const row of rows) {
        if (all) next.delete(row.id)
        else next.add(row.id)
      }
      return next
    })
  }
  const sceneGroups = React.useMemo(() => groupShotsByScene(visibleShots), [visibleShots])

  // 响应左栏场次/镜号索引及视频制作「编辑分镜」跳转聚焦
  React.useEffect(() => {
    if (!scrollTarget || scrollTarget.seq === lastHandledScrollSeqRef.current) return
    if (scrollTarget.kind === 'scene') {
      lastHandledScrollSeqRef.current = scrollTarget.seq
      const raf = window.requestAnimationFrame(() => {
        const el = document.getElementById(`jls-scene-${scrollTarget.id}`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
      return () => window.cancelAnimationFrame(raf)
    }
    if (scrollTarget.kind === 'shot') {
      const existsInEpisode = shots.some((s) => s.id === scrollTarget.id)
      if (!existsInEpisode) return
      setFocusedShotId(scrollTarget.id)
      setActiveScrollItemId(scrollTarget.id)
      if (scrollTarget.expandPrompt) {
        setExpandedPromptIds((prev) => {
          if (prev.has(scrollTarget.id)) return prev
          const next = new Set(prev)
          next.add(scrollTarget.id)
          return next
        })
      }
      const isVisible = visibleShots.some((s) => s.id === scrollTarget.id)
      if (!isVisible) {
        // 目标分镜被筛选隐藏时自动清除冲突筛选，待下一帧 DOM 出现后完成滚动定位
        if (keyword) setSearch('')
        if (onlyMissing) setOnlyMissing(false)
        if (onlyEmptyDialogue) setOnlyEmptyDialogue(false)
        return
      }
      lastHandledScrollSeqRef.current = scrollTarget.seq
      const raf = window.requestAnimationFrame(() => {
        const el = document.getElementById(`jls-shot-${scrollTarget.id}`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
      return () => window.cancelAnimationFrame(raf)
    }
  }, [
    onlyEmptyDialogue,
    onlyMissing,
    scrollTarget,
    setActiveScrollItemId,
    setFocusedShotId,
    setOnlyEmptyDialogue,
    setOnlyMissing,
    shots,
    visibleShots,
  ])

  // 主区滚动联动左栏场次/镜号高亮（Scroll-Spy）
  React.useEffect(() => {
    const root = listScrollRef.current
    if (!root || visibleShots.length === 0 || typeof IntersectionObserver === 'undefined') return
    const visibleMap = new Map<string, number>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.shotId
          if (!id) continue
          if (entry.isIntersecting) visibleMap.set(id, entry.boundingClientRect.top)
          else visibleMap.delete(id)
        }
        let topId = ''
        let minTop = Number.POSITIVE_INFINITY
        for (const [id, top] of visibleMap) {
          if (top < minTop) {
            minTop = top
            topId = id
          }
        }
        if (topId) setActiveScrollItemId(topId)
      },
      { root, threshold: 0.15 },
    )
    root.querySelectorAll('[data-shot-id]').forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [visibleShots, density, setActiveScrollItemId])

  const pickerShot = React.useMemo(
    () => shots.find((item) => item.id === refPickerShotId) ?? null,
    [refPickerShotId, shots],
  )
  const pickerAssets = pickerFilter === 'all' ? assets : assets.filter((a) => a.type === pickerFilter)

  const toggleExpandPrompt = (shotId: string) => {
    setExpandedPromptIds((prev) => {
      const next = new Set(prev)
      if (next.has(shotId)) next.delete(shotId)
      else next.add(shotId)
      return next
    })
  }

  const toggleExpandRefs = (shotId: string) => {
    setExpandedRefShotIds((prev) => {
      const next = new Set(prev)
      if (next.has(shotId)) next.delete(shotId)
      else next.add(shotId)
      return next
    })
  }

  const toggleDialogueSync = (shotId: string) => {
    setSyncDisabledShotIds((prev) => {
      const next = new Set(prev)
      if (next.has(shotId)) next.delete(shotId)
      else next.add(shotId)
      return next
    })
  }

  const commitShotDialogue = async (shot: StudioShotRow, rawValue: string) => {
    const cleaned = rawValue.trim()
    const currentStored = shot.dialogue === EMPTY_DIALOGUE_PLACEHOLDER ? '' : shot.dialogue.trim()
    const shouldSyncPrompt = !syncDisabledShotIds.has(shot.id)
    const synced = shouldSyncPrompt
      ? syncDialogueIntoPrompt(shot.prompt, cleaned)
      : { prompt: shot.prompt, changed: false }
    if (cleaned === currentStored && !synced.changed) return
    await patchStudioShotNode(
      shot.id,
      {
        dialogue: cleaned,
        ...(synced.changed ? { prompt: synced.prompt } : {}),
      },
      scope,
    )
    if (synced.changed) {
      onNotify(`#${String(shot.index).padStart(2, '0')} 台词已同步回写到视频提示词`, 'success')
    }
  }

  const handleMoveShot = async (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= shots.length) return
    const nextOrder = shots.map((item) => item.id)
    ;[nextOrder[index], nextOrder[target]] = [nextOrder[target], nextOrder[index]]
    await reorderStudioShots(nextOrder, scope)
  }

  const handleDropReorder = async (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return
    const ids = shots.map((s) => s.id)
    const fromIdx = ids.indexOf(sourceId)
    const toIdx = ids.indexOf(targetId)
    if (fromIdx < 0 || toIdx < 0) return
    ids.splice(fromIdx, 1)
    ids.splice(toIdx, 0, sourceId)
    await reorderStudioShots(ids, scope)
    onNotify('已更新分镜顺序', 'info')
  }

  const handleToggleRef = async (shot: StudioShotRow, assetId: string) => {
    try {
      await toggleShotReferenceAsset(shot.id, shot.refIds, assetId, scope)
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '更新参考图绑定失败', 'warn')
    }
  }

  const handleMoveRef = async (shot: StudioShotRow, assetId: string, delta: -1 | 1) => {
    try {
      await moveShotReferenceAsset(shot.id, shot.refIds, assetId, delta, scope)
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '调整参考图顺序失败', 'warn')
    }
  }

  const handleReorderRef = async (
    shot: StudioShotRow,
    sourceAssetId: string,
    targetAssetId: string,
  ) => {
    if (!sourceAssetId || !targetAssetId || sourceAssetId === targetAssetId) return
    try {
      const nextIndex = await reorderShotReferenceAsset(
        shot.id,
        shot.refIds,
        sourceAssetId,
        targetAssetId,
        scope,
      )
      if (nextIndex >= 0) {
        const assetName = assetById.get(sourceAssetId)?.name
        onNotify(
          assetName
            ? `已将「${assetName}」调至 图${nextIndex + 1}`
            : `参考图顺序已更新为 图${nextIndex + 1}`,
          'info',
        )
      }
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '拖拽调整参考图顺序失败', 'warn')
    }
  }

  const handleInlineGenerateMissingAsset = async (asset: StudioAssetCard) => {
    if (generatingAssetIds.has(asset.id)) return
    setGeneratingAssetIds((prev) => new Set(prev).add(asset.id))
    onNotify(`开始就地补生缺失资产「${asset.name}」…`)
    try {
      await generateStudioAsset(asset.id, scope)
      onNotify(`资产「${asset.name}」已出图，相关分镜已就绪`, 'success')
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : `补生「${asset.name}」失败`, 'warn')
    } finally {
      setGeneratingAssetIds((prev) => {
        const next = new Set(prev)
        next.delete(asset.id)
        return next
      })
    }
  }

  const handleCreateShot = async () => {
    if (!newPrompt.trim()) {
      onNotify('请填写视频画面提示词', 'warn')
      return
    }
    try {
      await createStudioShotNode(
        {
          title: newTitle.trim() || `镜 ${String(shots.length + 1).padStart(2, '0')}`,
          duration: Number(newDuration) || 5,
          ratio: newRatio,
          dialogue: newDialogue,
          prompt: newPrompt,
        },
        scope,
      )
      setNewTitle('')
      setNewDialogue('')
      setNewPrompt('')
      setCreateOpen(false)
      onNotify('已新增分镜条目', 'success')
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '新增分镜失败', 'warn')
    }
  }

  const handleDeleteShot = async (shot: StudioShotRow) => {
    if (!(await confirmStudioDelete(`确定删除分镜「${shot.title}」吗？`))) return
    await deleteStudioShotNode(shot.id, scope)
    onNotify(`已删除分镜「${shot.title}」`)
  }

  const renderShotMoreMenu = (shot: StudioShotRow, fullIndex: number) => (
    <Popover
      opened={menuShotId === shot.id}
      onChange={(next) => setMenuShotId(next ? shot.id : null)}
      position="bottom-end"
      shadow="md"
      width={176}
      withinPortal
    >
      <Popover.Target>
        <button
          type="button"
          className="jls-btn-icon"
          data-size="sm"
          title="分镜操作（放大编辑、排序、删除）"
          aria-label={`分镜 ${shot.index} 更多操作`}
          onClick={(e) => {
            e.stopPropagation()
            setMenuShotId((prev) => (prev === shot.id ? null : shot.id))
          }}
        >
          <IconDots size={15} />
        </button>
      </Popover.Target>
      <Popover.Dropdown p={6}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <button
            type="button"
            className="jls-pop-item"
            onClick={() => {
              setMenuShotId(null)
              onOpenPromptEditor({
                nodeId: shot.id,
                kind: 'shot',
                title: shot.title,
                prompt: shot.prompt,
                previewImageUrl: shot.posterUrl,
              })
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <IconArrowsMaximize size={14} />
              <span>放大编辑提示词</span>
            </span>
          </button>
          <button
            type="button"
            className="jls-pop-item"
            onClick={() => {
              setMenuShotId(null)
              setPickerFilter('all')
              setRefPickerShotId(shot.id)
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <IconPhotoPlus size={14} />
              <span>勾选参考图 ({shot.refIds.length})</span>
            </span>
          </button>
          <button
            type="button"
            className="jls-pop-item"
            disabled={fullIndex <= 0}
            onClick={() => {
              setMenuShotId(null)
              void handleMoveShot(fullIndex, -1)
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <IconArrowUp size={14} />
              <span>上移一位</span>
            </span>
          </button>
          <button
            type="button"
            className="jls-pop-item"
            disabled={fullIndex < 0 || fullIndex >= shots.length - 1}
            onClick={() => {
              setMenuShotId(null)
              void handleMoveShot(fullIndex, 1)
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <IconArrowDown size={14} />
              <span>下移一位</span>
            </span>
          </button>
          <button
            type="button"
            className="jls-pop-item"
            data-danger="true"
            style={{ borderTop: '1px solid var(--jls-hair)', marginTop: 2, paddingTop: 8 }}
            onClick={() => {
              setMenuShotId(null)
              void handleDeleteShot(shot)
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <IconTrash size={14} />
              <span>删除此分镜</span>
            </span>
          </button>
        </div>
      </Popover.Dropdown>
    </Popover>
  )

  return (
    <div className="jls-stage jls-shots-stage" data-batch={batchMode}>
      <div className="jls-stage-header">
        {batchMode ? <>
          <div className="jls-toolbar-group">
            <label className="jls-batch-all">
              <input type="checkbox" aria-label="全选当前分镜" checked={selectedIds.length > 0 && selectedIds.length === visibleShots.length}
                ref={el => { if (el) el.indeterminate = selectedIds.length > 0 && selectedIds.length < visibleShots.length }}
                onChange={() => toggleGroup(visibleShots)} />
              {visibleShots.length === shots.length ? '全选' : '全选筛选结果'}
            </label>
            <span className="jls-muted">已选 {selectedIds.length} / {visibleShots.length} 镜</span>
          </div>
          <div className="jls-toolbar-group">
            <button type="button" className="jls-btn-primary" data-compact="true" disabled={!selectedIds.length} onClick={() => setDialog('prompt')}>修改提示词</button>
            <button type="button" className="jls-btn-ghost" data-compact="true" disabled={!selectedIds.length || !assets.length}
              title={assets.length ? '添加、替换或移除参考图' : '本集暂无参考资产'} onClick={() => setDialog('refs')}>管理参考图</button>
            <button type="button" className="jls-btn-ghost" data-compact="true" onClick={cancelBatch}>退出多选</button>
          </div>
        </> : <>
        <div className="jls-toolbar-group">
          <NeonJellyCyan size={22} />
          <span className="jls-text-lg jls-shot-table-title">分镜总览</span>
          <span className="jls-dot-badge">
            <span
              className="jls-dot"
              data-tone={stats.shotsWithMissingRefs > 0 ? 'amber' : stats.totalShots > 0 ? 'done' : 'neutral'}
            />
            <span>
              {keyword ? visibleShots.length + ' / ' : ''}{stats.totalShots} 镜 · {stats.totalDurationSeconds}s
            </span>
          </span>
        </div>

        <div className="jls-toolbar-group">
          {batchScope && <ShotDoctor key={batchScope} shots={shots} incoming={doctorRequest} consumed={clearDoctorRequest} apply={async (shot, text) => {
            const batch = buildShotFix(useRFStore.getState(), batchScope, shot, text)
            await saveBatch(batch, false, persist)
            const latest = useRFStore.getState()
            if (latest.graphProvenanceKey !== batchScope) return
            if (latest.nodes.find(n => n.id === shot.id)?.data.prompt !== text.trim()) {
              throw Error('保存返回的提示词已变化，请核对当前分镜后再操作。')
            }
            setBatchHistory(history => [...history.slice(-9), batch])
            onNotify('第 ' + shot.index + ' 镜提示词已更新，可撤销。原视频保留，未重新生成。', 'success')
          }} />}
          <input className="jls-input jls-shot-search" type="search" placeholder="搜索分镜" title="搜索镜号、标题、场次、台词、提示词或参考图名称" aria-label="搜索分镜"
            value={search} onChange={event => setSearch(event.target.value)} />
          {lastBatch && <button type="button" className="jls-btn-ghost" data-compact="true"
            title={'撤销上次批量修改 · ' + lastBatch.label + ' ' + lastBatch.patches.length + ' 镜'}
            disabled={undoing} onClick={() => void undo()}><IconArrowBackUp size={15} />撤销批改</button>}
          <button type="button" className={visibleShots.length > 0 ? 'jls-btn-primary' : 'jls-btn-ghost'} data-compact="true" disabled={!visibleShots.length || undoing}
            onClick={() => setBatchMode(true)}>批量编辑</button>
          {/* 舒适 / 紧凑视图密度切换 */}
          <div className="jls-seg-track" role="tablist" aria-label="分镜表密度">
            <button
              type="button"
              role="tab"
              aria-selected={density === 'comfortable'}
              className="jls-seg-tab"
              data-active={density === 'comfortable'}
              onClick={() => setDensity('comfortable')}
            >
              <IconLayoutRows size={13} />
              <span>舒适</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={density === 'compact'}
              className="jls-seg-tab"
              data-active={density === 'compact'}
              onClick={() => setDensity('compact')}
            >
              <IconLayoutList size={13} />
              <span>紧凑</span>
            </button>
          </div>

          {stats.shotsWithMissingRefs > 0 && (
            <button
              type="button"
              className="jls-btn-ghost"
              data-compact="true"
              onClick={() => setOnlyMissing(!onlyMissing)}
              style={
                onlyMissing
                  ? { borderColor: 'color-mix(in srgb, var(--jls-fail) 55%, transparent)', background: 'var(--jls-fail-bg)', color: 'var(--jls-fail)' }
                  : undefined
              }
            >
              <span className="jls-dot" data-tone="amber" />
              <span>{onlyMissing ? '显示全部' : `缺图镜 (${stats.shotsWithMissingRefs})`}</span>
            </button>
          )}

          {onlyEmptyDialogue && (
            <button
              type="button"
              className="jls-btn-ghost"
              data-compact="true"
              onClick={() => setOnlyEmptyDialogue(false)}
            >
              <span>退出空台词筛选</span>
            </button>
          )}

          <button type="button" className="jls-btn-ghost" data-compact="true" onClick={() => setCreateOpen(true)}>
            <IconPlus size={14} />
            <span>新增分镜</span>
          </button>

          <button type="button" className="jls-btn-ghost" data-compact="true" onClick={onBackToProduction}>
            <IconArrowLeft size={15} aria-hidden="true" />
            <span>返回分镜制作</span>
          </button>

        </div>
        </>}
      </div>

      {dialog && <StudioShotBatchDialog kind={dialog} selected={selectedIds} scope={batchScope} assets={assets}
        persist={persist} onClose={() => setDialog(null)} onSaved={batch => {
          setBatchHistory(history => [...history.slice(-9), batch])
          cancelBatch()
          setSearch('')
          onNotify('已保存 ' + batch.patches.length + ' 镜的' + batch.label + '修改，可在总览撤销', 'success')
        }} />}

      {/* 按场次吸顶分组的分镜列表 */}
      <div ref={listScrollRef} className="jls-scroll" style={{ flex: 1, padding: '14px 18px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {visibleShots.length === 0 ? (
          <div className="jls-empty-stage">
            <NeonJellyCyan size={42} className="jls-jelly-float" />
            <div className="jls-text-lg">
              {keyword || onlyEmptyDialogue ? '没有匹配的分镜' : onlyMissing ? '太好了，没有缺图的分镜' : '本集还没有分镜条目'}
            </div>
            <div className="jls-text-sm jls-muted">
              {keyword || onlyEmptyDialogue || onlyMissing
                ? '清除筛选可查看本集全部分镜。'
                : '可以在步骤 1 拆解剧本，或点击「新增分镜」手动添加。'}
            </div>
            {keyword || onlyEmptyDialogue || onlyMissing ? (
              <button type="button" className="jls-btn-primary" onClick={() => { setSearch(''); setOnlyMissing(false); setOnlyEmptyDialogue(false) }}>
                查看全部分镜
              </button>
            ) : (
              <div className="jls-toolbar-group">
                <button type="button" className="jls-btn-ghost" onClick={() => setCreateOpen(true)}>
                  <IconPlus size={14} />
                  <span>手动新增分镜</span>
                </button>
                <button type="button" className="jls-btn-primary" onClick={() => onGoStep(1)}>
                  <span>回到剧本台</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          sceneGroups.map((group) => (
            <section
              key={group.id}
              id={`jls-scene-${group.id}`}
              className="jls-scene-group"
            >
              {/* 场次吸顶标题 */}
              <div className="jls-scene-sticky-header">
                <div className="jls-toolbar-group">
                  <span>
                    {batchMode && <input type="checkbox" aria-label={'选择场次 ' + group.groupIndex} checked={group.shots.every(row => selected.has(row.id))}
                      onChange={() => toggleGroup(group.shots)} />}
                    场 {group.groupIndex} · {group.title}
                  </span>
                  <span className="jls-text-xs jls-muted">{group.shots.length} 镜</span>
                </div>
                {group.missingRefCount > 0 ? (
                  <span className="jls-dot-badge">
                    <span className="jls-dot" data-tone="fail" />
                    <span>{group.missingRefCount} 镜缺图</span>
                  </span>
                ) : (
                  <span className="jls-dot-badge">
                    <span className="jls-dot" data-tone="done" />
                    <span>本场就绪</span>
                  </span>
                )}
              </div>

              {group.shots.map((shot) => {
                const fullIndex = shots.findIndex((s) => s.id === shot.id)
                const hasMissing = shot.missingRefNames.length > 0
                const statusTone = shot.videoUrl ? 'done' : hasMissing ? 'fail' : 'done'
                const statusText = shot.videoUrl
                  ? '已成片'
                  : hasMissing
                    ? `缺${shot.missingRefNames.length}图`
                    : `${shot.refIds.length}图就绪`

                const dragProps = {
                  draggable: !batchMode,
                  onDragStart: (e: React.DragEvent) => {
                    if (draggingRef) return
                    setDraggingShotId(shot.id)
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', shot.id)
                  },
                  onDragOver: (e: React.DragEvent) => {
                    if (draggingRef) return
                    e.preventDefault()
                    if (draggingShotId && draggingShotId !== shot.id) {
                      setDragOverShotId(shot.id)
                    }
                  },
                  onDragLeave: () => {
                    if (dragOverShotId === shot.id) setDragOverShotId(null)
                  },
                  onDrop: (e: React.DragEvent) => {
                    if (draggingRef) return
                    e.preventDefault()
                    const sourceId = draggingShotId || e.dataTransfer.getData('text/plain')
                    setDraggingShotId(null)
                    setDragOverShotId(null)
                    if (sourceId && sourceId !== shot.id) {
                      void handleDropReorder(sourceId, shot.id)
                    }
                  },
                  onDragEnd: () => {
                    setDraggingShotId(null)
                    setDragOverShotId(null)
                  },
                }

                const checkbox = batchMode && <input type="checkbox" aria-label={'选择分镜 ' + shot.index} checked={selected.has(shot.id)}
                  onChange={() => toggleGroup([shot])} />
                /* 紧凑模式：每镜一行 */
                if (density === 'compact') {
                  const previewAssets = shot.refIds
                    .slice(0, 3)
                    .map((id) => assetById.get(id))
                    .filter((a): a is StudioAssetCard => Boolean(a))
                  const extraCount = Math.max(0, shot.refIds.length - previewAssets.length)
                  const promptFirstLine = shot.prompt.split('\n').find((l) => l.trim()) || shot.prompt || '（暂无提示词）'
                  return (
                    <div
                      key={shot.id}
                      id={`jls-shot-${shot.id}`}
                      data-shot-id={shot.id}
                      className="jls-shot-compact-row"
                      data-missing={hasMissing}
                      data-focused={focusedShotId === shot.id ? 'true' : undefined}
                      onMouseDown={() => setFocusedShotId(shot.id)}
                      onFocusCapture={() => setFocusedShotId(shot.id)}
                      style={
                        dragOverShotId === shot.id
                          ? { borderColor: 'var(--jls-accent)', boxShadow: '0 0 0 2px var(--jls-accent-soft)' }
                          : undefined
                      }
                      {...dragProps}
                    >
                      {checkbox}
                      <span className="jls-drag-handle" title="拖拽调整顺序">
                        <IconGripVertical size={13} />
                        <span>#{String(shot.index).padStart(2, '0')}</span>
                      </span>

                      <div className="jls-compact-thumbs">
                        {previewAssets.map((a) => (
                          <div key={a.id} className="jls-compact-thumb" title={a.name}>
                            {a.imageUrl ? <img src={a.imageUrl} alt={a.name} /> : <span>缺</span>}
                          </div>
                        ))}
                        {extraCount > 0 && <span className="jls-text-xs jls-muted">+{extraCount}</span>}
                        {previewAssets.length === 0 && <span className="jls-text-xs jls-subtle">无参考图</span>}
                      </div>

                      <span className="jls-truncate jls-muted" title={shot.dialogue}>
                        {shot.dialogue === '（无独立台词摘要）' ? '—' : shot.dialogue}
                      </span>

                      <button
                        type="button"
                        className="jls-truncate"
                        onClick={() =>
                          onOpenPromptEditor({
                            nodeId: shot.id,
                            kind: 'shot',
                            title: shot.title,
                            prompt: shot.prompt,
                            previewImageUrl: shot.posterUrl,
                          })
                        }
                        title={shot.prompt}
                        style={{
                          background: 'none',
                          border: 0,
                          padding: 0,
                          textAlign: 'left',
                          color: 'var(--jls-ink)',
                          cursor: 'pointer',
                          fontSize: 'var(--jls-fs-sm)',
                        }}
                      >
                        <strong className="jls-compact-title">{shot.title}</strong>{promptFirstLine}
                      </button>

                      <span className="jls-mono jls-text-xs jls-muted">
                        {shot.duration}s·{shot.ratio}
                      </span>

                      <span className="jls-dot-badge">
                        <span className="jls-dot" data-tone={statusTone} />
                        <span>{statusText}</span>
                      </span>

                      {renderShotMoreMenu(shot, fullIndex)}
                    </div>
                  )
                }

                /* 舒适模式：减负 4 控件卡头 + 大缩略图叠放参考画廊 + 段落高亮提示词 */
                const isExpanded = expandedPromptIds.has(shot.id)
                const isLongPrompt = shot.prompt.length > 210
                const displayTitle = stripScenePrefixFromShotTitle(shot.title)
                const resolvedRefs = shot.refIds
                  .map((refId, rIdx) => ({ refId, rIdx, asset: assetById.get(refId) }))
                  .filter((entry): entry is { refId: string; rIdx: number; asset: StudioAssetCard } => Boolean(entry.asset))
                const isStacked = resolvedRefs.length > 3 && !expandedRefShotIds.has(shot.id)
                const deckOverlap =
                  resolvedRefs.length >= 8 ? '-76px' : resolvedRefs.length >= 6 ? '-62px' : '-44px'
                const deckHoverOverlap =
                  resolvedRefs.length >= 8 ? '-32px' : resolvedRefs.length >= 6 ? '-20px' : '-10px'

                return (
                  <article
                    key={shot.id}
                    id={`jls-shot-${shot.id}`}
                    data-shot-id={shot.id}
                    className="jls-card jls-shot-card"
                    data-missing={hasMissing}
                    data-focused={focusedShotId === shot.id ? 'true' : undefined}
                    data-dragging={draggingShotId === shot.id}
                    data-drag-over={dragOverShotId === shot.id}
                    onMouseDown={() => setFocusedShotId(shot.id)}
                    onFocusCapture={() => setFocusedShotId(shot.id)}
                    {...dragProps}
                  >
                    {/* 精简 4 控件卡头：#01 拖拽手柄 | 去重前缀标题 | 14s·16:9 弹出配置 | 状态 + ⋯ */}
                    <div className="jls-shot-header">
                      {checkbox}
                      <span className="jls-drag-handle" title="按住拖拽调整镜序">
                        <IconGripVertical size={14} />
                        <span>#{String(shot.index).padStart(2, '0')}</span>
                      </span>

                      {renamingShotId === shot.id ? (
                        <input
                          type="text"
                          aria-label={`分镜 ${shot.index} 标题`}
                          className="jls-shot-title-input"
                          autoFocus
                          value={renamingShotTitle}
                          onChange={(event) => setRenamingShotTitle(event.currentTarget.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              const val = renamingShotTitle.trim()
                              setRenamingShotId(null)
                              if (val && val !== displayTitle && val !== shot.title) {
                                void patchStudioShotNode(shot.id, { label: val }, scope)
                              }
                            } else if (event.key === 'Escape') {
                              setRenamingShotId(null)
                            }
                          }}
                          onBlur={() => {
                            const val = renamingShotTitle.trim()
                            setRenamingShotId(null)
                            if (val && val !== displayTitle && val !== shot.title) {
                              void patchStudioShotNode(shot.id, { label: val }, scope)
                            }
                          }}
                        />
                      ) : (
                        <div className="jls-shot-title-wrap">
                          <span className="jls-shot-title-text jls-truncate" title={shot.title}>
                            {displayTitle}
                          </span>
                          <button
                            type="button"
                            className="jls-crumb-icon-act"
                            style={{ width: 22, height: 22, flexShrink: 0 }}
                            title="重命名分镜标题"
                            aria-label={`重命名分镜 ${shot.index}`}
                            onClick={() => {
                              setRenamingShotId(shot.id)
                              setRenamingShotTitle(displayTitle)
                            }}
                          >
                            <IconPencil size={12} />
                          </button>
                        </div>
                      )}

                      {/* 合并胶囊：时长 · 画幅（点击弹出微调） */}
                      <Popover
                        opened={metaPopoverShotId === shot.id}
                        onChange={(next) => setMetaPopoverShotId(next ? shot.id : null)}
                        position="bottom-end"
                        shadow="md"
                        width={210}
                        withinPortal
                      >
                        <Popover.Target>
                          <button
                            type="button"
                            className="jls-btn-ghost jls-mono"
                            data-compact="true"
                            onClick={() =>
                              setMetaPopoverShotId((prev) => (prev === shot.id ? null : shot.id))
                            }
                            title="点击调整时长与画幅"
                          >
                            <span>
                              {shot.duration}s · {shot.ratio}
                            </span>
                            <IconChevronDown size={13} />
                          </button>
                        </Popover.Target>
                        <Popover.Dropdown p={10}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div>
                              <div className="jls-text-xs jls-muted" style={{ marginBottom: 4 }}>镜头时长</div>
                              <select
                                aria-label={`分镜 ${shot.index} 时长`}
                                className="jls-select"
                                value={shot.duration}
                                onChange={(e) =>
                                  void patchStudioShotNode(shot.id, { duration: Number(e.currentTarget.value) }, scope)
                                }
                                style={{ width: '100%', height: 30, padding: '0 8px' }}
                              >
                                {DURATION_OPTIONS.map((sec) => (
                                  <option key={sec} value={sec}>
                                    {sec} 秒
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <div className="jls-text-xs jls-muted" style={{ marginBottom: 4 }}>画幅比例</div>
                              <select
                                aria-label={`分镜 ${shot.index} 画幅`}
                                className="jls-select"
                                value={shot.ratio}
                                onChange={(e) =>
                                  void patchStudioShotNode(shot.id, { ratio: e.currentTarget.value }, scope)
                                }
                                style={{ width: '100%', height: 30, padding: '0 8px' }}
                              >
                                {RATIO_OPTIONS.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </Popover.Dropdown>
                      </Popover>

                      <span className="jls-dot-badge">
                        <span className="jls-dot" data-tone={statusTone} />
                        <span>{statusText}</span>
                      </span>

                      {renderShotMoreMenu(shot, fullIndex)}
                    </div>

                    {/* 主体三栏（左参考图 ｜ 中台词/旁白/独白 ｜ 右视频提示词；平铺展开参考图时自动上排全宽让位） */}
                    <div
                      className="jls-shot-grid"
                      data-refs-expanded={resolvedRefs.length > 3 && !isStacked ? 'true' : undefined}
                    >
                      {/* 左栏：绑定参考图 */}
                      <div className="jls-shot-refs-pane">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span className="jls-text-sm jls-muted" style={{ fontWeight: 600 }}>
                            绑定参考图 ({shot.refIds.length}/10)
                          </span>
                          <div className="jls-toolbar-group" style={{ gap: 6 }}>
                            {resolvedRefs.length > 3 && (
                              <button
                                type="button"
                                className="jls-card-action-link"
                                onClick={() => toggleExpandRefs(shot.id)}
                                title={isStacked ? '临时平铺展开全部参考图' : '收起为单行叠放以节省空间'}
                              >
                                {isStacked ? '平铺展开' : '收起叠放'}
                              </button>
                            )}
                            {resolvedRefs.length > 0 && (
                              <button
                                type="button"
                                className="jls-btn-ghost"
                                data-compact="true"
                                title="预览并编辑发给豆包的「图片1~图N：名称；用途」对应关系（支持脱敏改名）"
                                onClick={() =>
                                  setCaptionEditor({
                                    shotId: shot.id,
                                    shotTitle: shot.title,
                                    focusKey: null,
                                  })
                                }
                              >
                                <IconPencil size={12} />
                                <span>改图名/用途</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="jls-btn-ghost"
                              data-compact="true"
                              onClick={() => {
                                setPickerFilter('all')
                                setRefPickerShotId(shot.id)
                              }}
                            >
                              <IconPlus size={13} />
                              <span>勾选参考图</span>
                            </button>
                          </div>
                        </div>

                        {shot.refIds.length === 0 ? (
                          <div
                            className="jls-text-sm jls-muted"
                            style={{
                              padding: '18px 12px',
                              borderRadius: 9,
                              border: '1px dashed var(--jls-hair-strong)',
                              textAlign: 'center',
                            }}
                          >
                            当前为纯文生视频，可点击「勾选参考图」关联资产
                          </div>
                        ) : (
                          /* ≤3 张大卡平铺；>3 张默认单行重叠叠放、鼠标悬停丝滑扇开浮出顶层，支持一键平铺 */
                          <div
                            className={isStacked ? 'jls-ref-deck' : undefined}
                            data-ref-dragging={draggingRef?.shotId === shot.id ? 'true' : undefined}
                            style={
                              isStacked
                                ? ({
                                    ['--jls-deck-overlap' as string]: deckOverlap,
                                    ['--jls-deck-hover-overlap' as string]: deckHoverOverlap,
                                  } as React.CSSProperties)
                                : {
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fill, minmax(122px, 1fr))',
                                    gap: 8,
                                  }
                            }
                          >
                            {resolvedRefs.map(({ refId, rIdx, asset }) => {
                              const isAssetReady = asset.status === 'ready' && Boolean(asset.imageUrl)
                              const isGen = asset.status === 'generating' || generatingAssetIds.has(asset.id)
                              const canSortRefs = resolvedRefs.length > 1
                              const isRefDragging =
                                draggingRef?.shotId === shot.id && draggingRef.refId === refId
                              const isRefDragOver =
                                dragOverRef?.shotId === shot.id &&
                                dragOverRef.refId === refId &&
                                draggingRef?.shotId === shot.id &&
                                draggingRef.refId !== refId
                              const draggingFromIdx =
                                draggingRef?.shotId === shot.id
                                  ? shot.refIds.indexOf(draggingRef.refId)
                                  : -1
                              const dropSide = isRefDragOver
                                ? draggingFromIdx > rIdx
                                  ? 'left'
                                  : 'right'
                                : undefined
                              return (
                                <div
                                  key={refId}
                                  className={`jls-ref-card${isStacked ? ' jls-ref-deck-card' : ''}`}
                                  data-draggable={canSortRefs ? 'true' : undefined}
                                  data-dragging={isRefDragging ? 'true' : undefined}
                                  data-drop-side={dropSide}
                                  draggable={canSortRefs}
                                  onDragStart={(e) => {
                                    if (!canSortRefs) return
                                    e.stopPropagation()
                                    setDraggingShotId(null)
                                    setDragOverShotId(null)
                                    setDraggingRef({ shotId: shot.id, refId })
                                    setDragOverRef(null)
                                    e.dataTransfer.effectAllowed = 'move'
                                    e.dataTransfer.setData(
                                      'application/x-jls-ref',
                                      JSON.stringify({ shotId: shot.id, refId }),
                                    )
                                  }}
                                  onDragOver={(e) => {
                                    if (!draggingRef || draggingRef.shotId !== shot.id) return
                                    e.preventDefault()
                                    e.stopPropagation()
                                    e.dataTransfer.dropEffect = 'move'
                                    if (
                                      draggingRef.refId !== refId &&
                                      (dragOverRef?.shotId !== shot.id || dragOverRef?.refId !== refId)
                                    ) {
                                      setDragOverRef({ shotId: shot.id, refId })
                                    }
                                  }}
                                  onDragLeave={(e) => {
                                    if (!draggingRef || draggingRef.shotId !== shot.id) return
                                    e.stopPropagation()
                                    if (
                                      dragOverRef?.shotId === shot.id &&
                                      dragOverRef.refId === refId &&
                                      !e.currentTarget.contains(e.relatedTarget as Node | null)
                                    ) {
                                      setDragOverRef(null)
                                    }
                                  }}
                                  onDrop={(e) => {
                                    if (!draggingRef || draggingRef.shotId !== shot.id) return
                                    e.preventDefault()
                                    e.stopPropagation()
                                    const sourceRefId = draggingRef.refId
                                    setDraggingRef(null)
                                    setDragOverRef(null)
                                    if (sourceRefId && sourceRefId !== refId) {
                                      void handleReorderRef(shot, sourceRefId, refId)
                                    }
                                  }}
                                  onDragEnd={(e) => {
                                    e.stopPropagation()
                                    setDraggingRef(null)
                                    setDragOverRef(null)
                                  }}
                                  style={{
                                    border: `1px solid ${isAssetReady ? 'var(--jls-hair-strong)' : 'color-mix(in srgb, var(--jls-fail) 55%, transparent)'}`,
                                    ...(isStacked ? { zIndex: rIdx + 1 } : {}),
                                  }}
                                >
                                  <div
                                    role={isAssetReady && asset.imageUrl ? 'button' : undefined}
                                    tabIndex={isAssetReady && asset.imageUrl ? 0 : undefined}
                                    title={
                                      canSortRefs
                                        ? '按住可拖拽调整顺序；点击放大预览参考图'
                                        : '点击放大预览参考图'
                                    }
                                    onClick={() => {
                                      if (isAssetReady && asset.imageUrl) {
                                        setLightboxImage({
                                          url: asset.imageUrl,
                                          title: `图${rIdx + 1} · ${asset.name}`,
                                          subtitle: `${ASSET_TYPE_LABEL[asset.type]} · ${asset.ratio}`,
                                        })
                                      }
                                    }}
                                    style={{
                                      position: 'relative',
                                      width: '100%',
                                      aspectRatio: '16 / 10',
                                      background: 'var(--jls-media-mat)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      cursor: isAssetReady ? 'zoom-in' : 'default',
                                      overflow: 'hidden',
                                    }}
                                  >
                                    {isAssetReady && asset.imageUrl ? (
                                      <img
                                        src={asset.imageUrl}
                                        alt={asset.name}
                                        draggable={false}
                                        className="jls-asset-media-img"
                                      />
                                    ) : (
                                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: 6 }}>
                                        <NeonJellyAlert size={20} />
                                        <button
                                          type="button"
                                          className="jls-btn-danger-soft"
                                          style={{ height: 22, padding: '0 7px', fontSize: 'var(--jls-fs-xs)' }}
                                          disabled={isGen}
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            void handleInlineGenerateMissingAsset(asset)
                                          }}
                                        >
                                          <IconBolt size={11} />
                                          <span>{isGen ? '生图中' : '补生图'}</span>
                                        </button>
                                      </div>
                                    )}

                                    <span className="jls-media-pill" style={{ position: 'absolute', top: 4, left: 4 }}>
                                      图{rIdx + 1}
                                    </span>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        void handleToggleRef(shot, refId)
                                      }}
                                      title="解绑此参考图"
                                      style={{
                                        position: 'absolute',
                                        top: 4,
                                        right: 4,
                                        width: 20,
                                        height: 20,
                                        borderRadius: 6,
                                        border: 0,
                                        background: 'color-mix(in srgb, black 76%, transparent)',
                                        color: 'var(--jls-on-accent)',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                      }}
                                    >
                                      <IconX size={12} />
                                    </button>

                                    {canSortRefs && (
                                      <div
                                        className="jls-ref-quick-bar"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <button
                                          type="button"
                                          className="jls-ref-quick-btn"
                                          disabled={rIdx === 0}
                                          title="前移一位"
                                          aria-label={`将图${rIdx + 1}前移一位`}
                                          onClick={() => void handleMoveRef(shot, refId, -1)}
                                        >
                                          <IconChevronLeft size={12} />
                                        </button>
                                        {rIdx > 0 && (
                                          <button
                                            type="button"
                                            className="jls-ref-quick-btn jls-ref-quick-first"
                                            title="设为图1（排到最前面）"
                                            onClick={() =>
                                              void handleReorderRef(shot, refId, shot.refIds[0])
                                            }
                                          >
                                            设图1
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          className="jls-ref-quick-btn"
                                          disabled={rIdx === shot.refIds.length - 1}
                                          title="后移一位"
                                          aria-label={`将图${rIdx + 1}后移一位`}
                                          onClick={() => void handleMoveRef(shot, refId, 1)}
                                        >
                                          <IconChevronRight size={12} />
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  <div className="jls-ref-card-foot">
                                    {(() => {
                                      const shotRaw = rawNodeById.get(shot.id)
                                      const descMap = readReferenceImageDescriptions(
                                        (shotRaw?.data as Record<string, unknown> | undefined)?.referenceImageDescriptions,
                                      )
                                      const custom = descMap[refId] ?? (asset.imageUrl ? descMap[asset.imageUrl] : undefined)
                                      const displayName = custom?.name.trim() || asset.name
                                      const usageTip = custom?.usage.trim() ? `\n用途：${custom.usage.trim()}` : ''
                                      return (
                                        <button
                                          type="button"
                                          className="jls-text-xs jls-truncate"
                                          style={{
                                            flex: 1,
                                            minWidth: 0,
                                            background: 'none',
                                            border: 0,
                                            padding: 0,
                                            textAlign: 'left',
                                            cursor: 'pointer',
                                            fontWeight: 600,
                                            color: isAssetReady ? 'var(--jls-ink)' : 'var(--jls-fail)',
                                          }}
                                          title={`图${rIdx + 1}：${displayName}${usageTip}\n点击修改发给豆包的图片名称与用途`}
                                          onClick={() =>
                                            setCaptionEditor({
                                              shotId: shot.id,
                                              shotTitle: shot.title,
                                              focusKey: refId,
                                            })
                                          }
                                        >
                                          {displayName}
                                        </button>
                                      )
                                    })()}
                                    {canSortRefs && (
                                      <div className="jls-ref-step-group">
                                        <button
                                          type="button"
                                          className="jls-ref-step-btn"
                                          disabled={rIdx === 0}
                                          onClick={() => void handleMoveRef(shot, refId, -1)}
                                          title="前移一位"
                                          aria-label={`将图${rIdx + 1}前移一位`}
                                        >
                                          <IconChevronLeft size={12} />
                                        </button>
                                        <button
                                          type="button"
                                          className="jls-ref-step-btn"
                                          disabled={rIdx === shot.refIds.length - 1}
                                          onClick={() => void handleMoveRef(shot, refId, 1)}
                                          title="后移一位"
                                          aria-label={`将图${rIdx + 1}后移一位`}
                                        >
                                          <IconChevronRight size={12} />
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>

                      {/* 中栏：独立台词 / 旁白 / 独白工作区（自动从提示词提取 + 语速估算 + 改词原地回写提示词） */}
                      {(() => {
                        const baseDialogue = shot.dialogue === EMPTY_DIALOGUE_PLACEHOLDER ? '' : shot.dialogue
                        const currentDialogue = dialogueDrafts[shot.id] ?? baseDialogue
                        const parsedEntries = parseDialogueText(currentDialogue)
                        const speechStats = estimateDialogueSpeechStats(currentDialogue, shot.duration)
                        const syncEnabled = !syncDisabledShotIds.has(shot.id)
                        const uniqueRoles = Array.from(
                          new Map(
                            parsedEntries.map((entry) => [
                              `${entry.kind}:${entry.speaker}`,
                              { kind: entry.kind, speaker: entry.speaker },
                            ]),
                          ).values(),
                        )
                        const roleTone = (kind: DialogueEntryKind) =>
                          kind === 'narration' ? 'narration' : kind === 'monologue' ? 'monologue' : 'dialogue'

                        return (
                          <div className="jls-shot-dialogue-pane">
                            <div className="jls-shot-dialogue-head">
                              <div className="jls-shot-dialogue-title">
                                <span className="jls-text-sm jls-muted" style={{ fontWeight: 600 }}>
                                  台词 / 独白 / 旁白
                                </span>
                                {uniqueRoles.slice(0, 3).map((item) => (
                                  <span
                                    key={`${item.kind}:${item.speaker}`}
                                    className="jls-dialogue-role-pill"
                                    data-kind={roleTone(item.kind)}
                                  >
                                    {item.speaker}
                                  </span>
                                ))}
                              </div>
                              <button
                                type="button"
                                className="jls-card-action-link"
                                title="重新从右侧视频提示词提取台词/旁白"
                                onClick={() => {
                                  const extracted = extractDialogueTextFromPrompt(shot.prompt)
                                  setDialogueDrafts((prev) => ({ ...prev, [shot.id]: extracted }))
                                  void patchStudioShotNode(shot.id, { dialogue: extracted }, scope)
                                  onNotify(
                                    extracted
                                      ? `#${String(shot.index).padStart(2, '0')} 已重新从提示词提取台词`
                                      : `#${String(shot.index).padStart(2, '0')} 提示词中未检测到台词或旁白`,
                                    extracted ? 'success' : 'info',
                                  )
                                }}
                              >
                                <IconRefresh size={12} />
                                <span>重提</span>
                              </button>
                            </div>

                            <textarea
                              aria-label={`分镜 ${shot.index} 台词摘要`}
                              className="jls-shot-dialogue-input jls-scroll"
                              value={currentDialogue}
                              placeholder="无台词（纯画面 / 音效），可直接输入：&#10;老马：台词内容&#10;旁白：画外音内容"
                              onChange={(event) => {
                                const val = event.currentTarget.value
                                setDialogueDrafts((prev) => ({ ...prev, [shot.id]: val }))
                              }}
                              onBlur={(event) => {
                                const val = event.currentTarget.value
                                setDialogueDrafts((prev) => {
                                  const next = { ...prev }
                                  delete next[shot.id]
                                  return next
                                })
                                void commitShotDialogue(shot, val)
                              }}
                              onKeyDown={(event) => {
                                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                                  event.currentTarget.blur()
                                }
                              }}
                            />

                            <div className="jls-shot-dialogue-foot">
                              <span
                                className="jls-dialogue-pace"
                                data-overtime={speechStats.overtime ? 'true' : undefined}
                                title={
                                  speechStats.overtime
                                    ? `按 4.5 字/秒估算需 ${speechStats.estimatedSec}s，超出本镜目标 ${shot.duration}s，建议精简台词或调长镜头秒数`
                                    : `按 4.5 字/秒估算口播时长约 ${speechStats.estimatedSec}s`
                                }
                              >
                                {speechStats.spokenChars > 0
                                  ? `${speechStats.spokenChars}字 · 约${speechStats.estimatedSec}s / ${shot.duration}s${speechStats.overtime ? ' · 偏长' : ''}`
                                  : '无口播（纯画面）'}
                              </span>

                              <label
                                className="jls-dialogue-sync-toggle"
                                title="开启后，在此修改台词会自动精准回写到右侧视频提示词；关闭则仅保留作字幕/配音备忘"
                              >
                                <input
                                  type="checkbox"
                                  checked={syncEnabled}
                                  onChange={() => toggleDialogueSync(shot.id)}
                                />
                                <span>同步回提示词</span>
                              </label>
                            </div>
                          </div>
                        )
                      })()}

                      {/* 右栏：视频提示词 */}
                      <div className="jls-shot-text-pane">
                        <div
                          className="jls-prompt-preview"
                          style={{ padding: '10px 12px', flex: 1 }}
                          onClick={() => {
                            if (window.getSelection()?.toString().trim()) return
                            onOpenPromptEditor({
                              nodeId: shot.id,
                              kind: 'shot',
                              title: shot.title,
                              prompt: shot.prompt,
                              previewImageUrl: shot.posterUrl,
                            })
                          }}
                        >
                          <div className="jls-text-xs jls-muted" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <span style={{ fontWeight: 600 }}>视频提示词（{shot.prompt.length} 字）</span>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                              {isLongPrompt && (
                                <button
                                  type="button"
                                  className="jls-link-btn jls-text-xs"
                                  style={{ color: 'var(--jls-ink-2)' }}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    toggleExpandPrompt(shot.id)
                                  }}
                                >
                                  {isExpanded ? <IconChevronUp size={12} /> : <IconChevronDown size={12} />}
                                  <span>{isExpanded ? '收起' : '展开'}</span>
                                </button>
                              )}
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: 'var(--jls-accent-soft-ink)', fontWeight: 600 }}>
                                <IconArrowsMaximize size={12} />
                                <span>放大编辑</span>
                              </span>
                            </div>
                          </div>
                          <div
                            className={`jls-text-md jls-shot-prompt-body${isExpanded ? ' jls-scroll' : ''}`}
                            data-expanded={isExpanded ? 'true' : 'false'}
                          >
                            {renderHighlightedPrompt(shot.prompt)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </section>
          ))
        )}
      </div>

      {/* 无框大图预览 */}
      <StudioImageLightbox image={lightboxImage} onClose={() => setLightboxImage(null)} />

      {/* 弹窗：为当前分镜勾选绑定资产参考图 */}
      <Modal
        opened={Boolean(pickerShot)}
        onClose={() => setRefPickerShotId(null)}
        size="xl"
        centered
        title={
          pickerShot
            ? `勾选参考图 · #${String(pickerShot.index).padStart(2, '0')} ${pickerShot.title}（${pickerShot.refIds.length}/10）`
            : '勾选参考图'
        }
      >
        {pickerShot && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div className="jls-seg-track">
                {(['all', 'character', 'scene', 'prop'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className="jls-seg-tab"
                    data-active={pickerFilter === tab}
                    onClick={() => setPickerFilter(tab)}
                  >
                    {tab === 'all' ? `全部 (${assets.length})` : ASSET_TYPE_LABEL[tab]}
                  </button>
                ))}
              </div>
              <button type="button" className="jls-btn-primary" onClick={() => setRefPickerShotId(null)}>
                完成
              </button>
            </div>

            {pickerAssets.length === 0 ? (
              <div className="jls-text-sm jls-muted" style={{ padding: 28, textAlign: 'center' }}>
                暂无可选资产，请先在步骤 2 添加或生成资产图。
              </div>
            ) : (
              <div
                className="jls-scroll"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                  gap: 10,
                  maxHeight: 400,
                  paddingRight: 4,
                }}
              >
                {pickerAssets.map((asset) => {
                  const refOrder = pickerShot.refIds.indexOf(asset.id)
                  const checked = refOrder >= 0
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => void handleToggleRef(pickerShot, asset.id)}
                      style={{
                        padding: 8,
                        borderRadius: 10,
                        border: `1.5px solid ${checked ? 'var(--jls-accent)' : 'var(--jls-hair)'}`,
                        boxShadow: checked ? '0 0 0 2px var(--jls-accent-soft)' : undefined,
                        background: checked ? 'var(--jls-raised)' : 'var(--jls-card)',
                        color: 'var(--jls-ink)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        textAlign: 'left',
                      }}
                    >
                      <div
                        style={{
                          width: 72,
                          height: 50,
                          borderRadius: 7,
                          overflow: 'hidden',
                          background: 'var(--jls-media-mat)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {asset.imageUrl ? (
                          <img src={asset.imageUrl} alt={asset.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <NeonJellyAlert size={20} />
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="jls-text-sm jls-truncate" style={{ fontWeight: 600 }}>
                          {asset.name}
                        </div>
                        <div className="jls-text-xs jls-muted" style={{ marginTop: 2 }}>
                          {ASSET_TYPE_LABEL[asset.type]} · {asset.status === 'ready' ? '已出图' : '待生图'}
                        </div>
                      </div>
                      <span
                        className="jls-badge-neutral"
                        style={checked ? { background: 'var(--jls-accent)', color: 'var(--jls-on-accent)' } : undefined}
                      >
                        {checked ? `图${refOrder + 1}` : <IconCheck size={12} style={{ opacity: 0.2 }} />}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 弹窗：编辑发给豆包的参考图名称与用途 */}
      <ShotReferenceCaptionsModal
        shotId={captionEditor?.shotId ?? null}
        shotTitle={captionEditor?.shotTitle}
        focusKey={captionEditor?.focusKey}
        scope={scope}
        onClose={() => setCaptionEditor(null)}
        onNotify={onNotify}
      />

      {/* 弹窗：手动新增分镜 */}
      <Modal opened={createOpen} onClose={() => setCreateOpen(false)} title="新增分镜条目" centered size="md">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <TextInput
            label="分镜标题"
            placeholder={`例如：镜 ${String(shots.length + 1).padStart(2, '0')} · 拔剑破雨`}
            value={newTitle}
            onChange={(e) => setNewTitle(e.currentTarget.value)}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Select
              label="时长（秒）"
              value={newDuration}
              onChange={(val) => setNewDuration(val || '5')}
              data={DURATION_OPTIONS.map((s) => ({ value: String(s), label: `${s} 秒` }))}
            />
            <Select
              label="画幅比例"
              value={newRatio}
              onChange={(val) => setNewRatio(val || '9:16')}
              data={RATIO_OPTIONS.map((r) => ({ value: r, label: r }))}
            />
          </div>
          <TextInput
            label="台词 / 音效摘要（可选）"
            placeholder="例如：“想要剑匣，拿命来换！”"
            value={newDialogue}
            onChange={(e) => setNewDialogue(e.currentTarget.value)}
          />
          <Textarea
            label="视频生成提示词"
            placeholder="描述主体、动作、镜头运动与画面光影…"
            minRows={4}
            autosize
            value={newPrompt}
            onChange={(e) => setNewPrompt(e.currentTarget.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="jls-btn-ghost" onClick={() => setCreateOpen(false)}>
              取消
            </button>
            <button type="button" className="jls-btn-primary" onClick={() => void handleCreateShot()}>
              添加到分镜表
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
