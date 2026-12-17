import React from 'react'
import { Modal, TextInput } from '@mantine/core'
import { IconCheck, IconLoader2, IconRefresh, IconSearch, IconUpload } from '@tabler/icons-react'
import type { ProProjectAsset } from '../../../../packages/schemas/novel-pro'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import type { StudioAssetCard, StudioAssetType } from './studioProjectData'
import {
  fetchProjectAssetCatalog,
  isAssetFromCurrentScope,
  normalizeAssetMatchName,
  toStudioAssetType,
} from './studioCrossEpisodeAssets'
import { MAX_ASSET_REFERENCE_IMAGES } from './studioAssetActions'

export type ProjectAssetPickerMode = 'import' | 'reuse' | 'reference'

export type ProjectAssetCandidate = {
  key: string
  sourceId?: string
  name: string
  type: StudioAssetType
  imageUrl: string
  canvasName: string
  fromOtherEpisode: boolean
  alreadyInCurrentEpisode?: boolean
  rawProjectAsset?: ProProjectAsset
}

const TYPE_LABEL: Record<StudioAssetType, string> = {
  character: '角色',
  scene: '场景',
  prop: '道具',
}

type StudioProjectAssetPickerModalProps = {
  opened: boolean
  mode: ProjectAssetPickerMode
  scope: CreativeGuideScope | null
  currentAssets: readonly StudioAssetCard[]
  targetAsset: StudioAssetCard | null
  onClose: () => void
  onImportSelected: (sources: ProProjectAsset[]) => Promise<void>
  onReuseSelected: (target: StudioAssetCard, candidate: ProjectAssetCandidate) => Promise<void>
  onToggleReference: (target: StudioAssetCard, imageUrl: string) => Promise<void>
  onSwitchToLocalReferenceUpload?: (target: StudioAssetCard) => void
}

export function StudioProjectAssetPickerModal({
  opened,
  mode,
  scope,
  currentAssets,
  targetAsset,
  onClose,
  onImportSelected,
  onReuseSelected,
  onToggleReference,
  onSwitchToLocalReferenceUpload,
}: StudioProjectAssetPickerModalProps): JSX.Element {
  const [projectCatalog, setProjectCatalog] = React.useState<ProProjectAsset[]>([])
  const [loading, setLoading] = React.useState(false)
  const [loadError, setLoadError] = React.useState('')
  const [typeFilter, setTypeFilter] = React.useState<'all' | StudioAssetType>('all')
  const [sourceFilter, setSourceFilter] = React.useState<'all' | 'other' | 'current'>('all')
  const [query, setQuery] = React.useState('')
  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(() => new Set())
  const [submitting, setSubmitting] = React.useState(false)

  const loadCatalog = React.useCallback(async () => {
    if (!scope) {
      setProjectCatalog([])
      return
    }
    setLoading(true)
    setLoadError('')
    try {
      const list = await fetchProjectAssetCatalog(scope)
      setProjectCatalog(list)
    } catch (cause: unknown) {
      setProjectCatalog([])
      setLoadError(cause instanceof Error ? cause.message : '读取同项目资产失败')
    } finally {
      setLoading(false)
    }
  }, [scope])

  React.useEffect(() => {
    if (!opened) return
    setQuery('')
    setSelectedKeys(new Set())
    setTypeFilter(mode === 'reuse' && targetAsset ? targetAsset.type : 'all')
    setSourceFilter(mode === 'import' ? 'other' : 'all')
    void loadCatalog()
  }, [opened, mode, targetAsset, loadCatalog])

  // 本集已有的资产名与复用源集合，用于在「从其他分集导入」中提示避免重复导入
  const currentEpisodeNameKeys = React.useMemo(() => {
    const names = new Set<string>()
    for (const item of currentAssets) {
      const norm = normalizeAssetMatchName(item.name)
      if (norm) names.add(`${item.type}::${norm}`)
    }
    return names
  }, [currentAssets])

  // 合并「同项目其他分集资产」与「本集已出图资产」，按模式过滤与去重
  const allCandidates = React.useMemo<ProjectAssetCandidate[]>(() => {
    const out: ProjectAssetCandidate[] = []
    const seen = new Set<string>()

    // 1. 先放其他分集已出图资产（跨集共用优先可见）
    for (const item of projectCatalog) {
      if (!item.imageUrl?.trim()) continue
      if (isAssetFromCurrentScope(item, scope)) continue
      const key = `proj:${item.sourceId}`
      if (seen.has(key)) continue
      seen.add(key)
      const type = toStudioAssetType(item.role)
      const norm = normalizeAssetMatchName(item.name)
      out.push({
        key,
        sourceId: item.sourceId,
        name: item.name || '未命名资产',
        type,
        imageUrl: item.imageUrl,
        canvasName: item.canvasName || '其他分集',
        fromOtherEpisode: true,
        alreadyInCurrentEpisode: Boolean(norm && currentEpisodeNameKeys.has(`${type}::${norm}`)),
        rawProjectAsset: item,
      })
    }

    // 2. reuse / reference 模式也提供本集已出图资产（排除目标自身）
    if (mode !== 'import') {
      for (const item of currentAssets) {
        if (!item.imageUrl?.trim()) continue
        if (targetAsset && item.id === targetAsset.id) continue
        const key = `local:${item.id}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push({
          key,
          name: item.name,
          type: item.type,
          imageUrl: item.imageUrl,
          canvasName: '本集',
          fromOtherEpisode: false,
        })
      }
    }

    return out
  }, [projectCatalog, scope, mode, currentAssets, targetAsset, currentEpisodeNameKeys])

  const otherEpisodeCount = React.useMemo(
    () => allCandidates.filter((c) => c.fromOtherEpisode).length,
    [allCandidates],
  )
  const currentEpisodeCount = React.useMemo(
    () => allCandidates.filter((c) => !c.fromOtherEpisode).length,
    [allCandidates],
  )

  const filteredCandidates = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return allCandidates.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false
      if (mode !== 'import') {
        if (sourceFilter === 'other' && !item.fromOtherEpisode) return false
        if (sourceFilter === 'current' && item.fromOtherEpisode) return false
      }
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.canvasName.toLowerCase().includes(q) ||
          TYPE_LABEL[item.type].includes(q)
        )
      }
      return true
    })
  }, [allCandidates, typeFilter, sourceFilter, mode, query])

  const handleCardClick = async (candidate: ProjectAssetCandidate) => {
    if (submitting) return
    if (mode === 'import') {
      setSelectedKeys((prev) => {
        const next = new Set(prev)
        if (next.has(candidate.key)) next.delete(candidate.key)
        else next.add(candidate.key)
        return next
      })
      return
    }
    if (!targetAsset) return
    if (mode === 'reuse') {
      setSubmitting(true)
      try {
        await onReuseSelected(targetAsset, candidate)
        onClose()
      } finally {
        setSubmitting(false)
      }
      return
    }
    // reference 模式：点击即勾选/取消作为生图参考图
    await onToggleReference(targetAsset, candidate.imageUrl)
  }

  const handleConfirmImport = async () => {
    if (submitting || selectedKeys.size === 0) return
    const sources = allCandidates
      .filter((c) => selectedKeys.has(c.key) && c.rawProjectAsset)
      .map((c) => c.rawProjectAsset!)
    if (sources.length === 0) return
    setSubmitting(true)
    try {
      await onImportSelected(sources)
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const handleSelectAllNotImported = () => {
    const next = new Set(selectedKeys)
    for (const item of filteredCandidates) {
      if (!item.alreadyInCurrentEpisode) next.add(item.key)
    }
    setSelectedKeys(next)
  }

  const modalTitle =
    mode === 'import'
      ? '从同项目其他分集导入资产'
      : mode === 'reuse'
        ? `为「${targetAsset?.name ?? ''}」复用项目已有成品图`
        : `为「${targetAsset?.name ?? ''}」选择生图参考图（${targetAsset?.referenceImages.length ?? 0}/${MAX_ASSET_REFERENCE_IMAGES}）`

  const modalHint =
    mode === 'import'
      ? '勾选同项目其他分集已出图的角色 / 场景 / 道具，直接同步到本集左侧目录与卡片区（免重复生图）。'
      : mode === 'reuse'
        ? '点击下方任意已有资产，直接沿用其成品图作为本资产成品（不消耗生图，原历史图仍保留可切回）。'
        : '点击勾选已有资产作为生图模型参考（垫图），不会替换当前成品图；点击「重新生成」时生效。'

  return (
    <Modal opened={opened} onClose={onClose} title={modalTitle} centered size="lg">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="jls-text-sm jls-muted">{modalHint}</div>

        {/* 筛选条：来源 + 分类 + 搜索 */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {mode !== 'import' && (
            <div className="jls-seg-track" role="tablist" aria-label="资产来源筛选">
              {(
                [
                  { key: 'all', label: `全部 (${allCandidates.length})` },
                  { key: 'other', label: `其他分集 (${otherEpisodeCount})` },
                  { key: 'current', label: `本集 (${currentEpisodeCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={sourceFilter === tab.key}
                  className="jls-seg-tab"
                  data-active={sourceFilter === tab.key}
                  onClick={() => setSourceFilter(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <div className="jls-seg-track" role="tablist" aria-label="资产分类筛选">
            {(
              [
                { key: 'all', label: '全部分类' },
                { key: 'character', label: '角色' },
                { key: 'scene', label: '场景' },
                { key: 'prop', label: '道具' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={typeFilter === tab.key}
                className="jls-seg-tab"
                data-active={typeFilter === tab.key}
                onClick={() => setTypeFilter(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, minWidth: 150 }}>
            <TextInput
              size="xs"
              placeholder="搜索资产名称或分集…"
              leftSection={<IconSearch size={13} />}
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
            />
          </div>

          <button
            type="button"
            className="jls-btn-icon"
            data-size="sm"
            title="重新读取同项目资产"
            disabled={loading}
            onClick={() => void loadCatalog()}
          >
            <IconRefresh size={14} className={loading ? 'jls-spin' : undefined} />
          </button>
        </div>

        {loadError && (
          <div className="jls-text-xs" style={{ color: 'var(--jls-fail)' }}>
            读取同项目资产失败：{loadError}
          </div>
        )}

        {/* 资产卡片网格 */}
        {loading && allCandidates.length === 0 ? (
          <div
            className="jls-text-sm jls-muted"
            style={{ padding: '32px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <IconLoader2 size={16} className="jls-spin" />
            <span>正在读取同项目各分集已出图资产…</span>
          </div>
        ) : filteredCandidates.length === 0 ? (
          <div className="jls-text-sm jls-muted" style={{ padding: '32px 0', textAlign: 'center' }}>
            {mode === 'import'
              ? '同项目其他分集暂无可导入的已出图资产（请先在上一集完成资产生图）。'
              : '当前筛选下没有可用资产，可切换分类/来源或改为上传本地图。'}
          </div>
        ) : (
          <div
            className="jls-scroll"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(138px, 1fr))',
              gap: 10,
              maxHeight: 360,
              paddingRight: 4,
            }}
          >
            {filteredCandidates.map((cand) => {
              const refIdx =
                mode === 'reference' && targetAsset ? targetAsset.referenceImages.indexOf(cand.imageUrl) : -1
              const isSelected =
                mode === 'import'
                  ? selectedKeys.has(cand.key)
                  : mode === 'reference'
                    ? refIdx >= 0
                    : Boolean(targetAsset?.imageUrl && targetAsset.imageUrl === cand.imageUrl)
              return (
                <button
                  key={cand.key}
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCardClick(cand)}
                  style={{
                    padding: 0,
                    borderRadius: 10,
                    overflow: 'hidden',
                    border: isSelected ? '2px solid var(--jls-accent)' : '1px solid var(--jls-hair-strong)',
                    background: 'var(--jls-inset)',
                    cursor: submitting ? 'wait' : 'pointer',
                    textAlign: 'left',
                    position: 'relative',
                  }}
                >
                  <div style={{ aspectRatio: '4 / 3', width: '100%', overflow: 'hidden', position: 'relative' }}>
                    <img
                      src={cand.imageUrl}
                      alt={cand.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                    <span
                      className="jls-media-pill"
                      style={{
                        position: 'absolute',
                        top: 6,
                        left: 6,
                        maxWidth: '66%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {cand.canvasName}
                    </span>
                    {isSelected && (
                      <span
                        className="jls-badge-accent"
                        style={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          background: 'var(--jls-accent)',
                          color: 'var(--jls-on-accent)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2,
                        }}
                      >
                        {mode === 'reference' ? `图${refIdx + 1}` : <IconCheck size={12} />}
                      </span>
                    )}
                    {mode === 'import' && cand.alreadyInCurrentEpisode && !isSelected && (
                      <span
                        className="jls-media-pill"
                        style={{ position: 'absolute', bottom: 6, right: 6, color: 'var(--jls-done-ink)' }}
                      >
                        本集已有
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      padding: '6px 8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                    }}
                  >
                    <span className="jls-text-xs jls-truncate" style={{ fontWeight: 600, color: 'var(--jls-ink)' }}>
                      {cand.name}
                    </span>
                    <span className="jls-text-xs jls-muted" style={{ flexShrink: 0 }}>
                      {TYPE_LABEL[cand.type]}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {/* 底部操作条 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 6 }}>
          <div>
            {mode === 'import' && filteredCandidates.some((c) => !c.alreadyInCurrentEpisode) && (
              <button
                type="button"
                className="jls-btn-ghost"
                data-compact="true"
                onClick={handleSelectAllNotImported}
              >
                全选未导入项
              </button>
            )}
            {mode === 'reference' && targetAsset && onSwitchToLocalReferenceUpload && (
              <button
                type="button"
                className="jls-btn-ghost"
                onClick={() => {
                  onClose()
                  onSwitchToLocalReferenceUpload(targetAsset)
                }}
              >
                <IconUpload size={14} />
                <span>改为上传本地参考图</span>
              </button>
            )}
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {mode === 'import' ? (
              <>
                <button type="button" className="jls-btn-ghost" onClick={onClose}>
                  取消
                </button>
                <button
                  type="button"
                  className="jls-btn-primary"
                  disabled={submitting || selectedKeys.size === 0}
                  onClick={() => void handleConfirmImport()}
                >
                  <span>{submitting ? '导入中…' : `导入已选 (${selectedKeys.size} 项)`}</span>
                </button>
              </>
            ) : (
              <button type="button" className="jls-btn-primary" onClick={onClose}>
                完成
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}
