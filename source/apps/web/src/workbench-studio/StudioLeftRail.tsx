import React from 'react'
import {
  IconBox,
  IconChevronDown,
  IconChevronRight,
  IconFileText,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconListTree,
  IconPhoto,
  IconUsers,
  IconWorld,
} from '@tabler/icons-react'
import {
  countAssetShotReferences,
  extractScriptCharacters,
  extractScriptOutline,
  formatDurationClock,
  groupShotsByScene,
  type ResolvedScriptStageStatus,
  type StudioAssetCard,
  type StudioAssetType,
  type StudioEpisodeStats,
  type StudioShotRow,
} from './studioProjectData'
import {
  useStudioStore,
  type StudioAssetFilter,
  type StudioStep,
} from './studioStore'
import { NeonJellyCyan, NeonJellyPink, NeonJellyViolet } from './StudioMascots'

type StudioLeftRailProps = {
  step: StudioStep
  episodeTitle: string
  assets: StudioAssetCard[]
  shots: StudioShotRow[]
  stats: StudioEpisodeStats
  scriptStatus: ResolvedScriptStageStatus
}

const RAIL_TITLES: Record<StudioStep, string> = {
  1: '剧本大纲',
  2: '资产目录',
  3: '场次索引',
}

const ASSET_GROUPS: Array<{ type: StudioAssetType; label: string; icon: JSX.Element }> = [
  { type: 'character', label: '角色', icon: <IconUsers size={13} /> },
  { type: 'scene', label: '场景', icon: <IconWorld size={13} /> },
  { type: 'prop', label: '道具', icon: <IconBox size={13} /> },
]

export function StudioLeftRail({
  step,
  episodeTitle,
  assets,
  shots,
  stats,
  scriptStatus,
}: StudioLeftRailProps): JSX.Element {
  const collapsed = useStudioStore((s) => s.leftRailCollapsedByStep[step])
  const toggleCollapsed = useStudioStore((s) => s.toggleLeftRailCollapsedForStep)
  const activeScrollItemId = useStudioStore((s) => s.activeScrollItemId)
  const focusedShotId = useStudioStore((s) => s.focusedShotId)
  const setFocusedShotId = useStudioStore((s) => s.setFocusedShotId)
  const scriptTextSnapshot = useStudioStore((s) => s.scriptTextSnapshot)
  const assetFilter = useStudioStore((s) => s.assetFilter)
  const setAssetFilter = useStudioStore((s) => s.setAssetFilter)
  const assetStatusFilter = useStudioStore((s) => s.assetStatusFilter)
  const setAssetStatusFilter = useStudioStore((s) => s.setAssetStatusFilter)
  const shotsOnlyMissing = useStudioStore((s) => s.shotsOnlyMissing)
  const setShotsOnlyMissing = useStudioStore((s) => s.setShotsOnlyMissing)
  const shotsOnlyEmptyDialogue = useStudioStore((s) => s.shotsOnlyEmptyDialogue)
  const setShotsOnlyEmptyDialogue = useStudioStore((s) => s.setShotsOnlyEmptyDialogue)
  const requestScrollTo = useStudioStore((s) => s.requestScrollTo)
  const requestRetryVideoShot = useStudioStore((s) => s.requestRetryVideoShot)

  // 可展开折叠的组状态（步骤②角色/场景/道具默认全部展开，方便直接浏览与定位）
  const [charsOpen, setCharsOpen] = React.useState(true)
  const [openAssetGroups, setOpenAssetGroups] = React.useState<Record<StudioAssetType, boolean>>({
    character: true,
    scene: true,
    prop: true,
  })
  const [openSceneGroups, setOpenSceneGroups] = React.useState<Record<string, boolean>>({})

  const outlineItems = React.useMemo(
    () => (step === 1 ? extractScriptOutline(scriptTextSnapshot, 45) : []),
    [step, scriptTextSnapshot],
  )
  const scriptCharacters = React.useMemo(
    () => (step === 1 ? extractScriptCharacters(scriptTextSnapshot) : []),
    [step, scriptTextSnapshot],
  )
  const outlineTotalSeconds = React.useMemo(
    () => outlineItems.reduce((sum, item) => sum + item.estimatedSeconds, 0),
    [outlineItems],
  )
  const scriptCharCount = scriptTextSnapshot.trim().length

  const assetRefCounts = React.useMemo(
    () => countAssetShotReferences(assets, shots),
    [assets, shots],
  )

  const sceneGroups = React.useMemo(
    () => (step === 3 ? groupShotsByScene(shots) : []),
    [step, shots],
  )

  const activeShotHighlightId = React.useMemo(() => {
    if (focusedShotId && shots.some((s) => s.id === focusedShotId)) return focusedShotId
    return activeScrollItemId
  }, [activeScrollItemId, focusedShotId, shots])

  // 步骤③聚焦到某分镜时，自动展开对应场次组并将左栏镜号滚动到可见区域
  React.useEffect(() => {
    if (step !== 3 || !focusedShotId) return
    const targetGroup = sceneGroups.find((g) => g.shots.some((s) => s.id === focusedShotId))
    if (targetGroup) {
      setOpenSceneGroups((prev) => {
        const isCurrentlyOpen = prev[targetGroup.id] ?? targetGroup.groupIndex <= 2
        if (isCurrentlyOpen) return prev
        return { ...prev, [targetGroup.id]: true }
      })
    }
    const raf = window.requestAnimationFrame(() => {
      const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(focusedShotId) : focusedShotId.replace(/"/g, '\\"')
      const btn = document.querySelector<HTMLElement>(`[data-rail-shot-id="${escaped}"]`)
      btn?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
    return () => window.cancelAnimationFrame(raf)
  }, [focusedShotId, sceneGroups, step])

  const emptyDialogueCount = React.useMemo(
    () => shots.filter((s) => !s.dialogue.trim() || s.dialogue === '（无独立台词摘要）').length,
    [shots],
  )


  // 底部本集精简摘要：预计总时长与卡片动态标题（纯 UI 卡片风格，不改动任何步骤逻辑）
  const summaryDurationSec = stats.totalDurationSeconds > 0 ? stats.totalDurationSeconds : outlineTotalSeconds
  const summaryHeadline = React.useMemo(() => {
    if (stats.totalAssets > 0 && stats.missingAssets > 0) {
      return `还有 ${stats.missingAssets} 张资产待出图`
    }
    if (stats.totalShots > 0 && stats.doneVideos === stats.totalShots) {
      return '本集成片已全部完成'
    }
    if (stats.runningVideos > 0) {
      return `正在生成 ${stats.runningVideos} 条视频`
    }
    if (stats.totalShots > 0 && stats.shotsWithMissingRefs > 0) {
      return `${stats.shotsWithMissingRefs} 镜待补齐参考图`
    }
    if (stats.totalShots > 0 && stats.totalAssets > 0 && stats.missingAssets === 0) {
      return '资产与分镜已就绪'
    }
    if (scriptCharCount > 0) {
      return scriptStatus.isStepCompleted ? '剧本已同步待拆解' : '剧本编辑中'
    }
    return '待开始本集创作'
  }, [stats, scriptCharCount, scriptStatus.isStepCompleted])

  const summaryMascot =
    step === 2 ? (
      <NeonJellyViolet size={28} />
    ) : step === 3 ? (
      <NeonJellyCyan size={28} />
    ) : (
      <NeonJellyPink size={28} />
    )

  const renderCollapsedBody = () => {
    if (step === 1) {
      return (
        <button
          type="button"
          className="jls-rail-icon-btn"
          data-active="true"
          title={`剧本大纲 (${outlineItems.length} 场)`}
          onClick={() => toggleCollapsed(step)}
        >
          <IconListTree size={17} stroke={1.8} />
        </button>
      )
    }

    if (step === 2) {
      const filters: Array<{ key: StudioAssetFilter; label: string; icon: JSX.Element }> = [
        { key: 'all', label: `全部资产 (${assets.length})`, icon: <IconPhoto size={17} stroke={1.8} /> },
        { key: 'character', label: '角色', icon: <IconUsers size={17} stroke={1.8} /> },
        { key: 'scene', label: '场景', icon: <IconWorld size={17} stroke={1.8} /> },
        { key: 'prop', label: '道具', icon: <IconBox size={17} stroke={1.8} /> },
      ]
      return (
        <>
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              className="jls-rail-icon-btn"
              data-active={assetFilter === f.key}
              title={f.label}
              onClick={() => setAssetFilter(f.key)}
            >
              {f.icon}
              {f.key === 'all' && stats.missingAssets > 0 && (
                <span className="jls-rail-icon-dot" style={{ background: 'var(--jls-amber)' }} />
              )}
            </button>
          ))}
        </>
      )
    }

    if (step === 3) {
      return (
        <>
          {sceneGroups.slice(0, 10).map((group) => (
            <button
              key={group.id}
              type="button"
              className="jls-rail-icon-btn jls-mono jls-text-xs"
              data-active={activeScrollItemId === group.id}
              title={`场 ${group.groupIndex} · ${group.title}`}
              onClick={() => requestScrollTo({ kind: 'scene', id: group.id })}
            >
              <span>S{group.groupIndex}</span>
              {group.missingRefCount > 0 && (
                <span className="jls-rail-icon-dot" style={{ background: 'var(--jls-amber)' }} />
              )}
            </button>
          ))}
        </>
      )
    }

    return null
  }

  return (
    <aside className="jls-rail" data-collapsed={collapsed} aria-label={RAIL_TITLES[step]}>
      {/* 1. 头部：标题 + 按步骤记忆的折叠按钮 */}
      <div className="jls-rail-header">
        {!collapsed && <span className="jls-rail-title">{RAIL_TITLES[step]}</span>}
        <button
          type="button"
          className="jls-btn-icon"
          data-size="sm"
          title={collapsed ? '展开侧栏' : '折叠侧栏'}
          aria-label={collapsed ? '展开侧栏' : '折叠侧栏'}
          onClick={() => toggleCollapsed(step)}
        >
          {collapsed ? (
            <IconLayoutSidebarLeftExpand size={15} stroke={1.8} />
          ) : (
            <IconLayoutSidebarLeftCollapse size={15} stroke={1.8} />
          )}
        </button>
      </div>

      {collapsed ? (
        <div className="jls-scroll jls-rail-scroll">{renderCollapsedBody()}</div>
      ) : (
        <>
          {/* 2. 置顶区：按步骤展示状态筛选 / 问题置顶 / 统计 */}
          {step === 1 && (
            <div className="jls-rail-pinned">
              <div className="jls-text-xs jls-muted" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                <span>场次 <strong style={{ color: 'var(--jls-ink)' }}>{outlineItems.length}</strong></span>
                <span>{scriptCharCount} 字</span>
                <span className="jls-mono">
                  约 {formatDurationClock(outlineTotalSeconds > 0 ? outlineTotalSeconds : Math.round(scriptCharCount / 4))}
                </span>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="jls-rail-pinned">
              <div className="jls-rail-stat-row">
                <button
                  type="button"
                  className="jls-rail-chip"
                  data-active={assetStatusFilter === 'missing'}
                  onClick={() =>
                    setAssetStatusFilter(assetStatusFilter === 'missing' ? 'all' : 'missing')
                  }
                >
                  <span className="jls-dot" data-tone={stats.missingAssets > 0 ? 'amber' : 'neutral'} />
                  <span>缺图 {stats.missingAssets}</span>
                </button>
                <button
                  type="button"
                  className="jls-rail-chip"
                  data-active={assetStatusFilter === 'ready'}
                  onClick={() =>
                    setAssetStatusFilter(assetStatusFilter === 'ready' ? 'all' : 'ready')
                  }
                >
                  <span className="jls-dot" data-tone="done" />
                  <span>就绪 {stats.readyAssets}</span>
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="jls-rail-pinned">
              <div className="jls-rail-stat-row">
                <button
                  type="button"
                  className="jls-rail-chip"
                  data-active={shotsOnlyMissing}
                  onClick={() => {
                    const next = !shotsOnlyMissing
                    setShotsOnlyMissing(next)
                    if (next) setShotsOnlyEmptyDialogue(false)
                  }}
                >
                  <span className="jls-dot" data-tone={stats.shotsWithMissingRefs > 0 ? 'amber' : 'neutral'} />
                  <span>缺图镜 {stats.shotsWithMissingRefs}</span>
                </button>
                <button
                  type="button"
                  className="jls-rail-chip"
                  data-active={shotsOnlyEmptyDialogue}
                  onClick={() => {
                    const next = !shotsOnlyEmptyDialogue
                    setShotsOnlyEmptyDialogue(next)
                    if (next) setShotsOnlyMissing(false)
                  }}
                >
                  <span className="jls-dot" data-tone={emptyDialogueCount > 0 ? 'neutral' : 'done'} />
                  <span>空台词 {emptyDialogueCount}</span>
                </button>
              </div>
            </div>
          )}


          {/* 3. 中部可滚动明细列表（带 Scroll-Spy 当前项高亮） */}
          <div className="jls-scroll jls-rail-scroll">
            {step === 1 && (
              <>
                {outlineItems.length === 0 ? (
                  <div className="jls-text-xs jls-muted" style={{ padding: '10px 6px', lineHeight: 1.6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, color: 'var(--jls-ink-2)', fontWeight: 600 }}>
                      <IconFileText size={13} />
                      <span>暂无场次目录</span>
                    </div>
                    正文中使用「【第1幕】」「第1场」「场1」或 # 标题后，此处自动生成大纲与时长估算。
                  </div>
                ) : (
                  outlineItems.map((item) => {
                    const metaTag = [item.timeOfDay, item.intExt].filter(Boolean).join('·')
                    const hasExplicitPrefix = /^(?:场\s*\d+|第\s*[0-9一二三四五六七八九十百]+\s*[场幕章节段集回]|幕\s*\d+)/.test(item.title)
                    const primaryLine = [
                      item.sceneNumber !== null && !hasExplicitPrefix ? `场${item.sceneNumber}` : item.title,
                      metaTag,
                      item.location || (item.sceneNumber !== null && !hasExplicitPrefix && item.title !== `场${item.sceneNumber}` ? item.title.replace(/^场\d+\s*/, '') : ''),
                    ]
                      .filter(Boolean)
                      .join(' ')
                    const charBrief = item.characters.slice(0, 3).join('、')
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="jls-rail-detail-item"
                        data-current={activeScrollItemId === item.id}
                        title={`${primaryLine}（估算 ${item.estimatedSeconds}s，${item.overLimit ? '超过 45s 建议拆场' : '节奏正常'}）`}
                        onClick={() =>
                          requestScrollTo({
                            kind: 'script-line',
                            id: item.id,
                            charOffset: item.charOffset,
                          })
                        }
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 5, width: '100%' }}>
                          <span className="jls-truncate" style={{ fontWeight: 600, color: 'var(--jls-ink)' }}>
                            {primaryLine}
                          </span>
                          <span
                            className="jls-mono"
                            style={{
                              flexShrink: 0,
                              fontWeight: 600,
                              color: item.overLimit ? 'var(--jls-amber)' : 'var(--jls-ink-3)',
                            }}
                          >
                            {item.estimatedSeconds}s
                          </span>
                        </div>
                        {(charBrief || item.dialogueCount > 0) && (
                          <div className="jls-truncate jls-muted" style={{ width: '100%' }}>
                            {charBrief || '无标注人物'}
                            {item.dialogueCount > 0 ? ` · ${item.dialogueCount}句` : ''}
                          </div>
                        )}
                      </button>
                    )
                  })
                )}

                {/* 角色出场统计 */}
                {scriptCharacters.length > 0 && (
                  <div style={{ marginTop: 8, borderTop: '1px solid var(--jls-hair)', paddingTop: 6 }}>
                    <button
                      type="button"
                      className="jls-rail-group-btn"
                      onClick={() => setCharsOpen((v) => !v)}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {charsOpen ? <IconChevronDown size={13} /> : <IconChevronRight size={13} />}
                        <span>角色出场</span>
                      </span>
                      <span className="jls-mono">{scriptCharacters.length}</span>
                    </button>
                    {charsOpen && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 2 }}>
                        {scriptCharacters.slice(0, 12).map((ch) => (
                          <div
                            key={ch.name}
                            className="jls-text-xs"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '3px 8px',
                              color: 'var(--jls-ink-2)',
                            }}
                          >
                            <span className="jls-truncate">{ch.name}</span>
                            <span className="jls-muted jls-mono" style={{ flexShrink: 0 }}>
                              {ch.sceneCount > 0 ? `${ch.sceneCount}场` : `${ch.dialogueCount}句`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {step === 2 && (
              <>
                {ASSET_GROUPS.map((grp) => {
                  const groupItems = assets.filter((a) => a.type === grp.type)
                  const isOpen = openAssetGroups[grp.type]
                  const isFiltered = assetFilter === grp.type
                  return (
                    <div key={grp.type} style={{ marginBottom: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <button
                          type="button"
                          className="jls-rail-group-btn"
                          style={{ flex: 1 }}
                          onClick={() =>
                            setOpenAssetGroups((prev) => ({ ...prev, [grp.type]: !prev[grp.type] }))
                          }
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            {isOpen ? <IconChevronDown size={13} /> : <IconChevronRight size={13} />}
                            {grp.icon}
                            <span>{grp.label}</span>
                          </span>
                          <span className="jls-mono">{groupItems.length}</span>
                        </button>
                        <button
                          type="button"
                          className="jls-rail-chip"
                          data-active={isFiltered}
                          style={{ padding: '1px 6px' }}
                          title={isFiltered ? '点击显示全部分类' : `仅看${grp.label}`}
                          onClick={() => setAssetFilter(isFiltered ? 'all' : grp.type)}
                        >
                          筛
                        </button>
                      </div>

                      {isOpen && groupItems.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingLeft: 4 }}>
                          {groupItems.map((asset) => {
                            const refCount = assetRefCounts.get(asset.id) ?? 0
                            const isReady = asset.status === 'ready' && Boolean(asset.imageUrl)
                            return (
                              <button
                                key={asset.id}
                                type="button"
                                className="jls-rail-detail-item"
                                data-current={activeScrollItemId === asset.id}
                                title={`${asset.name} · 引用 ${refCount} 镜`}
                                onClick={() => {
                                  if (assetFilter !== 'all' && assetFilter !== asset.type) {
                                    setAssetFilter('all')
                                  }
                                  requestScrollTo({ kind: 'asset', id: asset.id })
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 7, width: '100%' }}>
                                  <span className="jls-rail-thumb">
                                    {asset.imageUrl ? (
                                      <img src={asset.imageUrl} alt={asset.name} />
                                    ) : (
                                      <span
                                        className="jls-dot"
                                        data-tone={asset.error ? 'fail' : 'amber'}
                                      />
                                    )}
                                  </span>
                                  <span className="jls-truncate" style={{ flex: 1, fontWeight: 600, color: isReady ? 'var(--jls-ink-2)' : 'var(--jls-amber)' }}>
                                    {asset.name}
                                  </span>
                                  <span className="jls-muted jls-mono" style={{ flexShrink: 0 }}>
                                    引{refCount}
                                  </span>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </>
            )}

            {step === 3 && (
              <>
                {sceneGroups.length === 0 ? (
                  <div className="jls-text-xs jls-muted" style={{ padding: '10px 6px' }}>
                    本集暂无分镜条目。
                  </div>
                ) : (
                  sceneGroups.map((group) => {
                    const isOpen = openSceneGroups[group.id] ?? group.groupIndex <= 2
                    const groupSeconds = group.shots.reduce((sum, s) => sum + s.duration, 0)
                    const isGroupActive =
                      activeShotHighlightId === group.id ||
                      group.shots.some((s) => s.id === activeShotHighlightId)
                    return (
                      <div key={group.id} style={{ marginBottom: 3 }}>
                        <button
                          type="button"
                          className="jls-rail-detail-item"
                          data-current={isGroupActive && !isOpen}
                          onClick={() => {
                            setOpenSceneGroups((prev) => ({ ...prev, [group.id]: !isOpen }))
                            requestScrollTo({ kind: 'scene', id: group.id })
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, width: '100%' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                              {isOpen ? <IconChevronDown size={12} /> : <IconChevronRight size={12} />}
                              <span className="jls-truncate" style={{ fontWeight: 600, color: 'var(--jls-ink)' }}>
                                场{group.groupIndex} · {group.title}
                              </span>
                            </span>
                            <span
                              className="jls-dot"
                              data-tone={group.missingRefCount > 0 ? 'amber' : 'done'}
                            />
                          </div>
                          <div className="jls-muted jls-mono" style={{ paddingLeft: 16 }}>
                            {group.shots.length}镜 · {groupSeconds}s
                          </div>
                        </button>

                        {isOpen && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 1, paddingLeft: 12, marginTop: 2 }}>
                            {group.shots.map((shot) => {
                              const missing = shot.missingRefNames.length > 0
                              return (
                                <button
                                  key={shot.id}
                                  type="button"
                                  className="jls-rail-detail-item"
                                  data-rail-shot-id={shot.id}
                                  data-current={activeShotHighlightId === shot.id}
                                  style={{ padding: '4px 7px' }}
                                  onClick={() => {
                                    setFocusedShotId(shot.id)
                                    requestScrollTo({ kind: 'shot', id: shot.id })
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, width: '100%' }}>
                                    <span className="jls-mono" style={{ fontWeight: 600 }}>
                                      #{String(shot.index).padStart(2, '0')}
                                    </span>
                                    <span className="jls-muted jls-mono">{shot.duration}s</span>
                                    {missing ? (
                                      <span style={{ color: 'var(--jls-amber)', fontWeight: 600 }}>缺图</span>
                                    ) : (
                                      <span className="jls-dot" data-tone={shot.videoUrl ? 'done' : 'neutral'} />
                                    )}
                                  </div>
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </>
            )}

          </div>

          {/* 4. 固定底部「本集进度卡片」（精简只读进度概览，不再与右上角主步骤按钮重复） */}
          <div className="jls-rail-summary-wrap" aria-label="本集进度概览">
            <div className="jls-rail-summary-card">
              <div className="jls-rail-summary-hero">
                <span className="jls-rail-summary-mascot">{summaryMascot}</span>
                <div className="jls-rail-summary-titles">
                  <div className="jls-rail-summary-headline jls-truncate" title={summaryHeadline}>
                    {summaryHeadline}
                  </div>
                  <div className="jls-rail-summary-sub jls-truncate">
                    {episodeTitle}
                    {summaryDurationSec > 0 ? ` · 约 ${formatDurationClock(summaryDurationSec)}` : ' · 实时同步'}
                  </div>
                </div>
              </div>

              <div className="jls-rail-summary-rows">
                <div className="jls-rail-summary-row">
                  <span>资产参考图</span>
                  <strong
                    className="jls-mono"
                    data-tone={
                      stats.totalAssets > 0 && stats.missingAssets === 0
                        ? 'done'
                        : stats.missingAssets > 0
                          ? 'amber'
                          : 'neutral'
                    }
                  >
                    {stats.readyAssets} / {stats.totalAssets}
                  </strong>
                </div>
                <div className="jls-rail-summary-row">
                  <span>分镜条目</span>
                  <strong className="jls-mono" data-tone={stats.totalShots > 0 ? 'normal' : 'neutral'}>
                    {stats.totalShots} 镜
                  </strong>
                </div>
                <div className="jls-rail-summary-row">
                  <span>已出成片</span>
                  <strong
                    className="jls-mono"
                    data-tone={
                      stats.totalShots > 0 && stats.doneVideos === stats.totalShots
                        ? 'done'
                        : stats.runningVideos > 0
                          ? 'accent'
                          : 'neutral'
                    }
                  >
                    {stats.doneVideos} / {stats.totalShots}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </aside>
  )
}
