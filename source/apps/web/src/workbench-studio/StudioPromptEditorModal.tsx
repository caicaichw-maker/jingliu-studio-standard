import React from 'react'
import { Modal } from '@mantine/core'
import { useLocalStorage } from '@mantine/hooks'
import {
  IconBookmarkPlus,
  IconCheck,
  IconFaceId,
  IconSparkles,
  IconTrash,
  IconUpload,
  IconWand,
  IconX,
} from '@tabler/icons-react'
import { NeonJellyCyan, NeonJellyViolet } from './StudioMascots'
import type { StudioPromptEditorTarget } from './studioStore'
import { getStandardDoubaoQualityFooter } from './studioDoubaoPromptUtils'
import {
  BUILTIN_FACE_PRESETS,
  FACE_ROLE_PRESETS,
  FACE_STYLE_LABELS,
  FACE_TRAIT_GROUPS,
  addCustomFaceToLibrary,
  applyFaceTraitsToPrompt,
  composeFaceTraitsSentence,
  faceImageUrlToFile,
  fileToCompactFaceDataUrl,
  loadCustomFaceLibrary,
  removeCustomFaceFromLibrary,
  removeFaceReferenceDirective,
  upsertFaceReferenceDirective,
  type BuiltinFacePreset,
  type CustomFacePreset,
  type FacePresetStyle,
} from './studioFaceStudio'

const ASSET_QUICK_TAGS = ['三视图设定板', '纯灰干净背景', '电影级打光', '高精度材质细节']
const SHOT_QUICK_TAGS = ['镜头缓慢推进', '环绕特写眼神', '慢动作细节飞溅', '自然动作惯性', '强电影光影']

type FaceStudioTab = 'reference' | 'traits'
type FaceStyleFilter = 'all' | FacePresetStyle | 'custom'

export type StudioPromptEditorModalProps = {
  target: StudioPromptEditorTarget | null
  /** 当前资产实时参考图列表（若不传则回退读取 target.referenceImages） */
  referenceImages?: string[]
  /** 根据项目当前画风自动预选参考脸分类 */
  defaultFaceStyle?: FacePresetStyle
  onClose: () => void
  onSave: (nodeId: string, nextPrompt: string) => Promise<void>
  onSaveAndRegenerate?: (target: StudioPromptEditorTarget, nextPrompt: string) => Promise<void>
  onApplyFaceReference?: (
    nodeId: string,
    source: { file?: File; existingUrl?: string; label: string },
    replaceUrl?: string | null,
  ) => Promise<{ url: string; refIndex: number; referenceImages: string[] }>
  onRemoveReferenceImage?: (nodeId: string, url: string) => Promise<string[]>
  onNotify?: (message: string, tone?: 'info' | 'success' | 'warn') => void
}

export function StudioPromptEditorModal({
  target,
  referenceImages: liveReferenceImages,
  defaultFaceStyle = 'realistic',
  onClose,
  onSave,
  onSaveAndRegenerate,
  onApplyFaceReference,
  onRemoveReferenceImage,
  onNotify,
}: StudioPromptEditorModalProps): JSX.Element {
  const [value, setValue] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const [saveError, setSaveError] = React.useState('')
  const [fontSize, setFontSize] = useLocalStorage({ key: 'jls.prompt.fontSize', defaultValue: 18 })
  const [lineHeight, setLineHeight] = useLocalStorage({ key: 'jls.prompt.lineHeight', defaultValue: 1.8 })
  const [expanded, setExpanded] = React.useState(false)
  const [showTags, setShowTags] = React.useState(false)
  const reading = target?.kind === 'shot'
  const originalRef = React.useRef('')

  // ── 选脸 / 捏五官面板状态 ──
  const [facePanelOpen, setFacePanelOpen] = React.useState(false)
  const [faceTab, setFaceTab] = React.useState<FaceStudioTab>('reference')
  const [styleFilter, setStyleFilter] = React.useState<FaceStyleFilter>('all')
  const [customFaces, setCustomFaces] = React.useState<CustomFacePreset[]>([])
  const [selectedFaceId, setSelectedFaceId] = React.useState<string | null>(null)
  const [appliedFaceRefUrl, setAppliedFaceRefUrl] = React.useState<string | null>(null)
  const [applyingFaceId, setApplyingFaceId] = React.useState<string | null>(null)
  const [removingRefUrl, setRemovingRefUrl] = React.useState<string | null>(null)
  const [selectedTraitIds, setSelectedTraitIds] = React.useState<string[]>([])
  const [activeRolePresetId, setActiveRolePresetId] = React.useState<string | null>(null)
  const [importingFaces, setImportingFaces] = React.useState(false)
  const importFaceInputRef = React.useRef<HTMLInputElement | null>(null)

  const targetNodeId = target?.nodeId ?? null
  const targetKind = target?.kind ?? null
  const targetAssetType = target?.assetType

  React.useEffect(() => {
    if (target) {
      setSaveError('')
      setValue(target.prompt)
      setShowTags(false)
      setExpanded(false)
      originalRef.current = target.prompt
      setAppliedFaceRefUrl(null)
      setSelectedFaceId(null)
      setSelectedTraitIds([])
      setActiveRolePresetId(null)
      setFaceTab('reference')
      setCustomFaces(loadCustomFaceLibrary())
      // 角色资产默认自动展开「选脸 / 调五官」，并按项目当前画风智能聚焦
      const shouldAutoOpen = target.kind === 'asset' && target.assetType === 'character'
      setFacePanelOpen(shouldAutoOpen)
      setStyleFilter(shouldAutoOpen ? defaultFaceStyle : 'all')
    }
    // 仅在切换打开的目标节点时重置，避免挂载参考图后触发 target 引用变化导致清空用户刚改好的正文
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetNodeId, targetKind, targetAssetType])

  const effectiveRefs = React.useMemo(
    () => liveReferenceImages ?? target?.referenceImages ?? [],
    [liveReferenceImages, target?.referenceImages],
  )

  const handleSave = React.useCallback(
    async (regenerate = false) => {
      if (!target || saving) return
      setSaving(true)
      setSaveError('')
      try {
        if (regenerate && onSaveAndRegenerate) {
          await onSaveAndRegenerate(target, value)
        } else {
          await onSave(target.nodeId, value)
        }
        onClose()
      } catch (cause: unknown) {
        setSaveError(cause instanceof Error ? cause.message : '请稍后重试。')
      } finally {
        setSaving(false)
      }
    },
    [onClose, onSave, onSaveAndRegenerate, saving, target, value],
  )

  const appendTag = (tag: string) => {
    setValue((prev) => {
      const trimmed = prev.trim()
      if (!trimmed) return tag
      return `${trimmed}${trimmed.endsWith('，') || trimmed.endsWith(',') ? '' : '，'}${tag}`
    })
  }

  // ── 选参考脸：将内置或自定义脸图挂载为资产参考垫图，并自动写入防串衣锚定句 ──
  const handleSelectReferenceFace = async (
    face: BuiltinFacePreset | CustomFacePreset,
  ) => {
    if (!target || target.kind !== 'asset' || !onApplyFaceReference || applyingFaceId) return
    setSelectedFaceId(face.id)
    setApplyingFaceId(face.id)
    try {
      const isAlreadyHostedLocal =
        face.imageUrl.startsWith('/assets/local/') || /^https?:\/\/[^/]+\/assets\/local\//i.test(face.imageUrl)
      const source = isAlreadyHostedLocal
        ? { existingUrl: face.imageUrl, label: face.name }
        : {
            file: await faceImageUrlToFile(face.imageUrl, face.name),
            label: face.name,
          }
      const result = await onApplyFaceReference(
        target.nodeId,
        source,
        appliedFaceRefUrl && effectiveRefs.includes(appliedFaceRefUrl) ? appliedFaceRefUrl : null,
      )
      setAppliedFaceRefUrl(result.url)
      setValue((prev) => upsertFaceReferenceDirective(prev, result.refIndex, face.name))
      onNotify?.(
        `已挂入参考脸「${face.name}」（图${result.refIndex}），并同步写入防串衣锚定句`,
        'success',
      )
    } catch (cause: unknown) {
      onNotify?.(cause instanceof Error ? cause.message : '挂载参考脸失败', 'warn')
    } finally {
      setApplyingFaceId(null)
    }
  }

  const handleApplyBuiltinFaceTextOnly = (face: BuiltinFacePreset) => {
    setSelectedFaceId(face.id)
    setValue((prev) => applyFaceTraitsToPrompt(prev, face.facePrompt, 'replace'))
    onNotify?.(`已将「${face.name}」的五官骨相写入提示词`, 'success')
  }

  const handleRemoveRef = async (url: string) => {
    if (!target || !onRemoveReferenceImage || removingRefUrl) return
    setRemovingRefUrl(url)
    try {
      await onRemoveReferenceImage(target.nodeId, url)
      if (appliedFaceRefUrl === url) {
        setAppliedFaceRefUrl(null)
        setSelectedFaceId(null)
        setValue((prev) => removeFaceReferenceDirective(prev))
      }
      onNotify?.('已移除该参考图', 'info')
    } catch (cause: unknown) {
      onNotify?.(cause instanceof Error ? cause.message : '移除参考图失败', 'warn')
    } finally {
      setRemovingRefUrl(null)
    }
  }

  // ── 收藏当前资产成品脸到「我的常用脸库」 ──
  const handleCollectCurrentPreviewFace = () => {
    if (!target?.previewImageUrl) return
    const next = addCustomFaceToLibrary({
      name: `${target.title || '角色'}·成品脸`,
      imageUrl: target.previewImageUrl,
      style: defaultFaceStyle,
    })
    setCustomFaces(next)
    setStyleFilter('custom')
    onNotify?.(`已将「${target.title}」收藏到「我的常用脸库」，后续项目随时可复刻`, 'success')
  }

  // ── 从本地批量导入常用参考脸 ──
  const handleImportLocalFaces = async (files: FileList | null) => {
    if (!files || files.length === 0 || importingFaces) return
    setImportingFaces(true)
    try {
      let latest = customFaces
      let addedCount = 0
      for (const file of Array.from(files)) {
        try {
          const dataUrl = await fileToCompactFaceDataUrl(file)
          const cleanName = file.name.replace(/\.[^.]+$/, '').trim() || '本地参考脸'
          latest = addCustomFaceToLibrary({
            name: cleanName,
            imageUrl: dataUrl,
            style: 'custom',
          })
          addedCount += 1
        } catch {
          // 跳过单个非图片文件
        }
      }
      setCustomFaces(latest)
      if (addedCount > 0) {
        setStyleFilter('custom')
        onNotify?.(`已导入 ${addedCount} 张参考脸到「我的常用脸库」`, 'success')
      } else {
        onNotify?.('未检测到可用的 PNG / JPG / WebP 图片', 'warn')
      }
    } finally {
      setImportingFaces(false)
      if (importFaceInputRef.current) importFaceInputRef.current.value = ''
    }
  }

  const handleDeleteCustomFace = (id: string, event: React.MouseEvent) => {
    event.stopPropagation()
    const next = removeCustomFaceFromLibrary(id)
    setCustomFaces(next)
    if (selectedFaceId === id) setSelectedFaceId(null)
    onNotify?.('已从我的常用脸库移除', 'info')
  }

  // ── 捏五官 / 发型词卡操作 ──
  const handleToggleTrait = (groupId: string, optionId: string, multi: boolean) => {
    setActiveRolePresetId(null)
    setSelectedTraitIds((prev) => {
      if (prev.includes(optionId)) {
        return prev.filter((id) => id !== optionId)
      }
      if (multi) {
        return [...prev, optionId]
      }
      const group = FACE_TRAIT_GROUPS.find((g) => g.id === groupId)
      const sameGroupIds = new Set(group?.options.map((o) => o.id) ?? [])
      return [...prev.filter((id) => !sameGroupIds.has(id)), optionId]
    })
  }

  const handleSelectRolePreset = (presetId: string, traitIds: readonly string[]) => {
    if (activeRolePresetId === presetId) {
      setActiveRolePresetId(null)
      setSelectedTraitIds([])
      return
    }
    setActiveRolePresetId(presetId)
    setSelectedTraitIds([...traitIds])
  }

  const composedTraitsText = React.useMemo(
    () => composeFaceTraitsSentence(selectedTraitIds),
    [selectedTraitIds],
  )

  const handleApplyTraitsToPrompt = (mode: 'replace' | 'append') => {
    if (!composedTraitsText) return
    setValue((prev) => applyFaceTraitsToPrompt(prev, composedTraitsText, mode))
    onNotify?.(
      mode === 'replace' ? '已将定制五官与发型写入提示词【面部设定】' : '已追加五官特征到提示词',
      'success',
    )
  }

  // ── 过滤当前展示的参考脸 ──
  const visibleFaces = React.useMemo<Array<BuiltinFacePreset | CustomFacePreset>>(() => {
    if (styleFilter === 'custom') return customFaces
    if (styleFilter === 'all') return [...customFaces, ...BUILTIN_FACE_PRESETS]
    return BUILTIN_FACE_PRESETS.filter((item) => item.style === styleFilter)
  }, [customFaces, styleFilter])

  const quickTags = target?.kind === 'asset' ? ASSET_QUICK_TAGS : SHOT_QUICK_TAGS
  const canShowFaceStudio = target?.kind === 'asset'
  const showLeftColumn = Boolean(target?.previewImageUrl || effectiveRefs.length > 0)

  const gridTemplateColumns = React.useMemo(() => {
    if (showLeftColumn && canShowFaceStudio && facePanelOpen) {
      return '200px minmax(300px, 1fr) 390px'
    }
    if (!showLeftColumn && canShowFaceStudio && facePanelOpen) {
      return 'minmax(320px, 1fr) 390px'
    }
    if (showLeftColumn) {
      return '220px 1fr'
    }
    return '1fr'
  }, [showLeftColumn, canShowFaceStudio, facePanelOpen])

  return (
    <Modal
      opened={Boolean(target)}
      onClose={onClose}
      size={reading ? 'min(1020px, 96vw)' : canShowFaceStudio && facePanelOpen ? 'min(1180px, 95vw)' : 'xl'}
      fullScreen={reading && expanded}
      classNames={{ content: reading ? 'jls-reading' : undefined }}
      yOffset={reading ? (expanded ? 0 : '2vh') : undefined}
      centered
      withCloseButton={false}
      styles={{
        content: {
          ...(reading && expanded ? { height: '100dvh', maxHeight: '100dvh' } : {}),
          background: 'var(--jls-panel)',
          border: '1px solid var(--jls-hair-strong)',
          borderRadius: 16,
          color: 'var(--jls-ink)',
        },
        body: { padding: reading ? 0 : 20 },
      }}
    >
      {target && (
        <div className={reading ? 'jls-reading-layout' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: reading ? 0 : 14 }}>
          {/* 顶栏 */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            {reading ? (
              <>
                <strong className="jls-reading-title" title={target.title}>{target.title}</strong>
                <div className="jls-reading-tools" data-expanded={expanded}>
                  <label>字号
                    <select value={fontSize} onChange={e => setFontSize(Number(e.target.value))}>
                      {[16, 17, 18, 19, 20, 22].map(size => <option key={size}>{size}</option>)}
                    </select>
                  </label>
                  <label>行距
                    <select value={lineHeight} onChange={e => setLineHeight(Number(e.target.value))}>
                      {[1.6, 1.8, 2].map(height => <option key={height} value={height}>{height.toFixed(1)}</option>)}
                    </select>
                  </label>
                  <button type="button" className="jls-btn-ghost" onClick={() => setExpanded(v => !v)}>
                    {expanded ? '退出全屏' : '全屏'}
                  </button>
                  <button type="button" className="jls-btn-ghost" onClick={onClose} aria-label="关闭编辑器"><IconX size={17} /></button>
                </div>
              </>
            ) : (
            <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {target.kind === 'asset' ? <NeonJellyViolet size={24} /> : <NeonJellyCyan size={24} />}
              <div>
                <div style={{ fontSize: 'var(--jls-fs-lg, 15px)', fontWeight: 700 }}>
                  专注提示词编辑 · {target.title}
                </div>
                <div style={{ fontSize: 'var(--jls-fs-xs)', color: 'var(--jls-ink-3)' }}>
                  Ctrl + Enter 保存提示词
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {canShowFaceStudio && (
                <button
                  type="button"
                  className={facePanelOpen ? 'jls-btn-accent-soft' : 'jls-btn-ghost'}
                  onClick={() => setFacePanelOpen((v) => !v)}
                  title="打开选脸与五官发型定制面板，告别 AI 撞脸"
                >
                  <IconFaceId size={15} />
                  <span>{facePanelOpen ? '收起选脸 / 调五官' : '选脸 / 调五官'}</span>
                </button>
              )}
              <button type="button" className="jls-btn-ghost" onClick={onClose}>
                关闭
              </button>
            </div>
            </>
            )}
          </div>

          {/* 主体多列区 */}
          <div
            className="jls-prompt-editor-grid"
            style={{
              display: 'grid',
              gridTemplateColumns,
              gap: 16,
              alignItems: 'start',
            }}
          >
            {/* 左列：成品预览 + 已挂参考图（可移除） + 快捷词 */}
            {showLeftColumn && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {target.previewImageUrl && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div
                      style={{
                        borderRadius: 12,
                        overflow: 'hidden',
                        border: '1px solid var(--jls-hair-strong)',
                        background: 'var(--jls-inset)',
                        aspectRatio: '16 / 10',
                      }}
                    >
                      <img
                        src={target.previewImageUrl}
                        alt={target.title}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    </div>
                    {canShowFaceStudio && (
                      <button
                        type="button"
                        className="jls-btn-ghost"
                        style={{ width: '100%', justifyContent: 'center', fontSize: 'var(--jls-fs-xs, 11.5px)', height: 28 }}
                        onClick={handleCollectCurrentPreviewFace}
                        title="把这张满意的成品角色收藏进我的常用脸库，以后其他角色/新项目一键套用"
                      >
                        <IconBookmarkPlus size={13} />
                        <span>收藏当前脸到我的脸库</span>
                      </button>
                    )}
                  </div>
                )}

                {effectiveRefs.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 'var(--jls-fs-xs, 11.5px)', color: 'var(--jls-accent)', fontWeight: 600 }}>
                      已挂参考图（提示词写图1~图{effectiveRefs.length}）
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                      {effectiveRefs.map((url, idx) => (
                        <div
                          key={url}
                          style={{
                            position: 'relative',
                            borderRadius: 8,
                            overflow: 'hidden',
                            aspectRatio: '1 / 1',
                            border:
                              appliedFaceRefUrl === url
                                ? '1.5px solid var(--jls-accent)'
                                : '1px solid color-mix(in srgb, var(--jls-accent) 38%, transparent)',
                            background: 'var(--jls-inset)',
                          }}
                        >
                          <img
                            src={url}
                            alt={`参考图${idx + 1}`}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              left: 3,
                              bottom: 3,
                              fontSize: 9.5,
                              fontWeight: 700,
                              padding: '1px 4px',
                              borderRadius: 4,
                              background: 'color-mix(in srgb, black 84%, transparent)',
                              color: 'var(--jls-accent-soft-ink)',
                            }}
                          >
                            图{idx + 1}
                          </span>
                          {canShowFaceStudio && onRemoveReferenceImage && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveRef(url)}
                              disabled={removingRefUrl === url}
                              title="移除该参考图"
                              style={{
                                position: 'absolute',
                                top: 3,
                                right: 3,
                                width: 17,
                                height: 17,
                                borderRadius: 999,
                                border: 0,
                                background: 'color-mix(in srgb, black 82%, transparent)',
                                color: 'var(--jls-on-accent)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              <IconX size={10} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ fontSize: 'var(--jls-fs-xs, 11.5px)', color: 'var(--jls-ink-3)' }}>点击快速追加常用词</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {quickTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="jls-btn-ghost"
                      style={{ fontSize: 'var(--jls-fs-xs, 11.5px)', padding: '3px 8px', height: 'auto', minHeight: 26 }}
                      onClick={() => appendTag(tag)}
                    >
                      ＋ {tag}
                    </button>
                  ))}
                  {target.kind === 'shot' && (
                    <button
                      type="button"
                      className="jls-btn-ghost"
                      style={{ fontSize: 'var(--jls-fs-xs, 11.5px)', padding: '3px 8px', height: 'auto', minHeight: 26 }}
                      title="若不小心删掉了画质与声音要求，可一键重新插回默认段落"
                      onClick={() => {
                        const footer = getStandardDoubaoQualityFooter()
                        setValue((prev) => {
                          const trimmed = prev.trim()
                          if (!trimmed) return footer
                          if (trimmed.includes('【视频画质要求】') || trimmed.includes('【声音要求】')) return prev
                          return `${trimmed}\n\n${footer}`
                        })
                      }}
                    >
                      ＋ 补回默认画质与声音要求
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 中列：完整提示词正文 */}
            <div className="jls-prompt-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div
                style={{
                  display: reading ? 'none' : 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 'var(--jls-fs-xs, 12px)',
                  color: 'var(--jls-ink-3)',
                }}
              >
                <span>完整提示词正文</span>
                <span>{value.length} 字</span>
              </div>
              {saveError && (
                <div role="alert" className="jls-text-sm" style={{ color: 'var(--jls-fail)' }}>
                  未能确认保存，已保留输入。{saveError}
                </div>
              )}
              <textarea
                aria-label="完整提示词正文"
                spellCheck={reading ? false : undefined}
                className="jls-textarea jls-scroll"
                rows={facePanelOpen ? 18 : 13}
                value={value}
                onChange={(event) => setValue(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                    event.preventDefault()
                    void handleSave()
                  }
                }}
                style={reading ? { fontSize, lineHeight } : {
                  width: '100%',
                  padding: 14,
                  fontSize: 'var(--jls-fs-md, 14px)',
                  lineHeight: 1.72,
                  resize: 'vertical',
                  minHeight: facePanelOpen ? 420 : 280,
                }}
                placeholder="输入完整的画面描述、主体动作、光影与镜头语言…"
              />
              {!showLeftColumn && (!reading || showTags) && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                  {quickTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="jls-btn-ghost"
                      style={{ fontSize: 'var(--jls-fs-xs, 11.5px)', padding: '3px 8px', height: 'auto', minHeight: 26 }}
                      onClick={() => appendTag(tag)}
                    >
                      ＋ {tag}
                    </button>
                  ))}
                  {target.kind === 'shot' && (
                    <button
                      type="button"
                      className="jls-btn-ghost"
                      style={{ fontSize: 'var(--jls-fs-xs, 11.5px)', padding: '3px 8px', height: 'auto', minHeight: 26 }}
                      title="若不小心删掉了画质与声音要求，可一键重新插回默认段落"
                      onClick={() => {
                        const footer = getStandardDoubaoQualityFooter()
                        setValue((prev) => {
                          const trimmed = prev.trim()
                          if (!trimmed) return footer
                          if (trimmed.includes('【视频画质要求】') || trimmed.includes('【声音要求】')) return prev
                          return `${trimmed}\n\n${footer}`
                        })
                      }}
                    >
                      ＋ 补回默认画质与声音要求
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 右列：选脸 / 捏五官双 Tab 定制面板 */}
            {canShowFaceStudio && facePanelOpen && (
              <aside className="jls-face-studio-panel">
                {/* 双 Tab 切换 */}
                <div className="jls-seg-track" role="tablist" aria-label="选脸与五官定制模式" style={{ width: '100%' }}>
                  <button
                    type="button"
                    role="tab"
                    className="jls-seg-tab"
                    data-active={faceTab === 'reference'}
                    aria-selected={faceTab === 'reference'}
                    style={{ flex: 1, height: 30, fontSize: 'var(--jls-fs-sm, 12.5px)', gap: 5 }}
                    onClick={() => setFaceTab('reference')}
                  >
                    <IconFaceId size={14} />
                    <span>选参考脸</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    className="jls-seg-tab"
                    data-active={faceTab === 'traits'}
                    aria-selected={faceTab === 'traits'}
                    style={{ flex: 1, height: 30, fontSize: 'var(--jls-fs-sm, 12.5px)', gap: 5 }}
                    onClick={() => setFaceTab('traits')}
                  >
                    <IconWand size={14} />
                    <span>捏五官 / 发型</span>
                  </button>
                </div>

                {/* Tab 1：选参考脸（内置三大画风 + 我的常用脸库） */}
                {faceTab === 'reference' && (
                  <div className="jls-face-studio-body">
                    <div className="jls-face-filter-row">
                      {(
                        [
                          ['all', '全部'],
                          ['realistic', '写实'],
                          ['cg', '3D CG'],
                          ['anime', '国漫'],
                          ['custom', `我的脸库${customFaces.length > 0 ? ` (${customFaces.length})` : ''}`],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          className="jls-face-chip"
                          data-active={styleFilter === key}
                          onClick={() => setStyleFilter(key)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="jls-face-toolbar">
                      <input
                        ref={importFaceInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        style={{ display: 'none' }}
                        onChange={(e) => void handleImportLocalFaces(e.currentTarget.files)}
                      />
                      <button
                        type="button"
                        className="jls-btn-ghost"
                        style={{ flex: 1, height: 28, fontSize: 'var(--jls-fs-xs, 11.5px)', justifyContent: 'center' }}
                        disabled={importingFaces}
                        onClick={() => importFaceInputRef.current?.click()}
                      >
                        <IconUpload size={13} />
                        <span>{importingFaces ? '导入中…' : '导入本地脸图'}</span>
                      </button>
                      {target.previewImageUrl && (
                        <button
                          type="button"
                          className="jls-btn-ghost"
                          style={{ height: 28, fontSize: 'var(--jls-fs-xs, 11.5px)' }}
                          onClick={handleCollectCurrentPreviewFace}
                        >
                          <IconBookmarkPlus size={13} />
                          <span>收藏当前脸</span>
                        </button>
                      )}
                    </div>

                    <div className="jls-face-grid jls-scroll">
                      {visibleFaces.length === 0 ? (
                        <div className="jls-face-empty">
                          <div>还没有收藏自定义参考脸</div>
                          <div style={{ fontSize: 'var(--jls-fs-xs, 11px)', opacity: 0.78 }}>
                            点上方「导入本地脸图」或「收藏当前脸」，即可打造专属演员库
                          </div>
                        </div>
                      ) : (
                        visibleFaces.map((face) => {
                          const isSelected = selectedFaceId === face.id
                          const isBusy = applyingFaceId === face.id
                          const styleBadge =
                            face.style === 'custom' ? '我的' : FACE_STYLE_LABELS[face.style]
                          return (
                            <div
                              key={face.id}
                              className="jls-face-card"
                              data-selected={isSelected}
                            >
                              <div
                                className="jls-face-thumb"
                                role="button"
                                tabIndex={0}
                                onClick={() => void handleSelectReferenceFace(face)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault()
                                    void handleSelectReferenceFace(face)
                                  }
                                }}
                                title={face.builtin ? `${face.name} · ${face.summary}（点击立即挂载为参考脸）` : `${face.name}（点击挂载为参考脸）`}
                              >
                                <img src={face.imageUrl} alt={face.name} loading="lazy" />
                                <span className="jls-face-style-pill">{styleBadge}</span>
                                {isSelected && (
                                  <span className="jls-face-picked-badge" aria-label="已选用">
                                    <IconCheck size={11} />
                                  </span>
                                )}
                                {!face.builtin && (
                                  <button
                                    type="button"
                                    className="jls-face-delete-btn"
                                    title="从我的常用脸库删除"
                                    onClick={(e) => handleDeleteCustomFace(face.id, e)}
                                  >
                                    <IconTrash size={11} />
                                  </button>
                                )}
                                {isBusy && (
                                  <div className="jls-face-busy-mask">挂载中…</div>
                                )}
                              </div>
                              <div className="jls-face-meta">
                                <div className="jls-face-name jls-truncate" title={face.name}>
                                  {face.name}
                                </div>
                                <div className="jls-face-actions">
                                  <button
                                    type="button"
                                    className="jls-face-mini-btn"
                                    data-primary="true"
                                    disabled={Boolean(applyingFaceId)}
                                    onClick={() => void handleSelectReferenceFace(face)}
                                  >
                                    {isSelected ? '已设垫图' : '设为垫图'}
                                  </button>
                                  {face.builtin && (
                                    <button
                                      type="button"
                                      className="jls-face-mini-btn"
                                      onClick={() => handleApplyBuiltinFaceTextOnly(face)}
                                      title="不挂参考图，仅把这张脸的中文骨相特征写入提示词"
                                    >
                                      仅文字
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>

                    <div className="jls-face-footnote">
                      点任意人脸自动挂为参考垫图并注入防串衣指令，保留角色原本服装与四视图构图。
                    </div>
                  </div>
                )}

                {/* Tab 2：捏五官 / 发型词卡 */}
                {faceTab === 'traits' && (
                  <div className="jls-face-studio-body">
                    {/* 短剧高频角色一键组合 */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div className="jls-face-group-head">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <IconSparkles size={12} style={{ color: 'var(--jls-accent)' }} />
                          <span>短剧角色一键骨相</span>
                        </span>
                        <span className="jls-muted">点一下自动勾好</span>
                      </div>
                      <div className="jls-face-chip-wrap">
                        {FACE_ROLE_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            className="jls-face-chip"
                            data-active={activeRolePresetId === preset.id}
                            onClick={() => handleSelectRolePreset(preset.id, preset.traitIds)}
                          >
                            {preset.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 5 组可滚动可视化特征词卡 */}
                    <div className="jls-face-traits-scroll jls-scroll">
                      {FACE_TRAIT_GROUPS.map((group) => (
                        <div key={group.id} className="jls-face-group">
                          <div className="jls-face-group-head">
                            <span>{group.title}</span>
                            <span className="jls-muted">{group.hint}</span>
                          </div>
                          <div className="jls-face-chip-wrap">
                            {group.options.map((opt) => {
                              const active = selectedTraitIds.includes(opt.id)
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  className="jls-face-chip"
                                  data-active={active}
                                  onClick={() => handleToggleTrait(group.id, opt.id, group.multi)}
                                  title={opt.promptText}
                                >
                                  {opt.label}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 底部实时预览 + 一键写入 */}
                    <div className="jls-face-compose-box">
                      <div className="jls-face-compose-preview">
                        {composedTraitsText || '点选上方角色预设或五官/发型标签，实时拼装差异化面部描述…'}
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <button
                          type="button"
                          className="jls-btn-primary"
                          style={{ flex: 1, height: 30, fontSize: 'var(--jls-fs-xs, 12px)', justifyContent: 'center' }}
                          disabled={!composedTraitsText}
                          onClick={() => handleApplyTraitsToPrompt('replace')}
                        >
                          写入 / 替换面部设定
                        </button>
                        <button
                          type="button"
                          className="jls-btn-ghost"
                          style={{ height: 30, fontSize: 'var(--jls-fs-xs, 12px)' }}
                          disabled={!composedTraitsText}
                          onClick={() => handleApplyTraitsToPrompt('append')}
                        >
                          追加
                        </button>
                        {selectedTraitIds.length > 0 && (
                          <button
                            type="button"
                            className="jls-btn-ghost"
                            style={{ height: 30, fontSize: 'var(--jls-fs-xs, 12px)', padding: '0 8px' }}
                            onClick={() => {
                              setSelectedTraitIds([])
                              setActiveRolePresetId(null)
                            }}
                          >
                            清空
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </aside>
            )}
          </div>

          {/* 底部保存栏 */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 12,
              borderTop: '1px solid var(--jls-hair)',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            {reading && (
              <div className="jls-reading-info">
                <span>{value.length} 字</span>
                {!showLeftColumn && (
                  <button type="button" className="jls-btn-ghost" aria-expanded={showTags} onClick={() => setShowTags(v => !v)}>
                    {showTags ? '收起快捷词' : '＋ 快捷提示词'}
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              className="jls-btn-ghost"
              onClick={() => setValue(originalRef.current)}
              disabled={saving}
            >
              {reading ? '还原原文' : '还原本次打开前内容'}
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              {reading && <span className="jls-reading-shortcut">Ctrl + Enter</span>}
              <button type="button" className="jls-btn-ghost" onClick={onClose} disabled={saving}>
                取消
              </button>
              <button
                type="button"
                className={onSaveAndRegenerate && target.kind === 'asset' ? 'jls-btn-ghost' : 'jls-btn-primary'}
                onClick={() => void handleSave(false)}
                disabled={saving}
              >
                {saving ? '保存中…' : '仅保存提示词'}
              </button>
              {onSaveAndRegenerate && target.kind === 'asset' && (
                <button
                  type="button"
                  className="jls-btn-primary"
                  onClick={() => void handleSave(true)}
                  disabled={saving}
                >
                  {saving ? '提交中…' : '保存并立即重新生图'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
