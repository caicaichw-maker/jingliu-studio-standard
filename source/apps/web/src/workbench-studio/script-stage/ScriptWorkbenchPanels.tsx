import React from 'react'
import {
  IconArrowRight,
  IconBook,
  IconChevronDown,
  IconChevronUp,
  IconClipboard,
  IconFileCode,
  IconFileText,
  IconPaperclip,
  IconPlayerStop,
  IconPlus,
  IconRefresh,
  IconTrash,
} from '@tabler/icons-react'
import { msxAspects } from '../../../../../packages/schemas/msx-storyboard'
import { NeonJellyPink } from '../StudioMascots'
import { extractScriptOutline, type ResolvedScriptStageStatus } from '../studioProjectData'
import { useStudioStore } from '../studioStore'
import type {
  ExtractedAssetDraft,
  ExtractedAssetRole,
  ExtractedShotDraft,
} from './studioProductionAssembler'
import type { ScriptInputSource } from './ScriptComposerDock'

export type ScriptStageSubTab = 'script' | 'assets' | 'shots'

const ROLE_LABEL: Record<ExtractedAssetRole, string> = {
  character: '角色',
  pet: '生物',
  scene: '场景',
  prop: '道具',
}

type ScriptWorkbenchPanelsProps = {
  activeTab: ScriptStageSubTab
  onChangeTab: (tab: ScriptStageSubTab) => void
  inputSource: ScriptInputSource
  onChangeInputSource: (next: ScriptInputSource) => void
  scriptInbox?: React.ReactNode
  onOpenJsonTool: () => void
  title: string
  scriptText: string
  onChangeTitle: (next: string) => void
  onChangeScriptText: (next: string) => void
  novelInput: string
  onChangeNovelInput: (next: string) => void
  onTriggerUploadDoc: (target?: 'script' | 'novel') => void
  onDropFiles: (files: FileList, target?: 'script' | 'novel') => void
  assets: readonly ExtractedAssetDraft[]
  onUpdateAsset: (id: string, patch: Partial<ExtractedAssetDraft>) => void
  onAddAsset: () => void
  onDeleteAsset: (id: string) => void
  onRunExtractAssetsOnly: () => void
  shots: readonly ExtractedShotDraft[]
  selfCheck: string
  scriptStatus: ResolvedScriptStageStatus
  onGoToAssetsStage: () => void
  onResyncToWorkbench: () => void
  running: boolean
  stageBanner: string
  statusText: string
  elapsedSec: number
  liveText: string
  error: string
  onStop: () => void
}

export function ScriptWorkbenchPanels({
  activeTab,
  onChangeTab,
  inputSource,
  onChangeInputSource,
  scriptInbox,
  onOpenJsonTool,
  title,
  scriptText,
  onChangeTitle,
  onChangeScriptText,
  novelInput,
  onChangeNovelInput,
  onTriggerUploadDoc,
  onDropFiles,
  assets,
  onUpdateAsset,
  onAddAsset,
  onDeleteAsset,
  onRunExtractAssetsOnly,
  shots,
  selfCheck,
  scriptStatus,
  onGoToAssetsStage,
  onResyncToWorkbench,
  running,
  stageBanner,
  statusText,
  elapsedSec,
  liveText,
  error,
  onStop,
}: ScriptWorkbenchPanelsProps): JSX.Element {
  const [showLivePeek, setShowLivePeek] = React.useState(false)
  const [expandedShotIds, setExpandedShotIds] = React.useState<Record<string, boolean>>({})
  const scriptTextareaRef = React.useRef<HTMLTextAreaElement | null>(null)
  const livePeekRef = React.useRef<HTMLPreElement | null>(null)
  const autoFollowScriptRef = React.useRef(true)
  const autoFollowLiveRef = React.useRef(true)
  const isAutoScrollingRef = React.useRef(false)
  const scrollTarget = useStudioStore((s) => s.scrollTarget)
  const setActiveScrollItemId = useStudioStore((s) => s.setActiveScrollItemId)
  const scriptOutline = React.useMemo(() => extractScriptOutline(scriptText, 45), [scriptText])

  // 每次新启动流式生成时恢复自动跟底
  React.useEffect(() => {
    if (running) {
      autoFollowScriptRef.current = true
      autoFollowLiveRef.current = true
    }
  }, [running])

  // 正文流式写入时自动滚底跟随（若用户手动上滚回看，则暂停跟底不抢鼠标；滚回底部自动恢复）
  React.useLayoutEffect(() => {
    if (!running || activeTab !== 'script' || inputSource !== 'script' || !autoFollowScriptRef.current) return
    const el = scriptTextareaRef.current
    if (!el) return
    isAutoScrollingRef.current = true
    el.scrollTop = el.scrollHeight
    const raf = window.requestAnimationFrame(() => {
      if (scriptTextareaRef.current && autoFollowScriptRef.current) {
        scriptTextareaRef.current.scrollTop = scriptTextareaRef.current.scrollHeight
      }
      isAutoScrollingRef.current = false
    })
    return () => {
      window.cancelAnimationFrame(raf)
      isAutoScrollingRef.current = false
    }
  }, [running, activeTab, inputSource, scriptText])

  // 实时流预览窗（<pre>）自动滚底跟随
  React.useLayoutEffect(() => {
    if (!running || !showLivePeek || !autoFollowLiveRef.current) return
    const el = livePeekRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [running, showLivePeek, liveText])

  const syncOutlineHighlightByOffset = React.useCallback(
    (charPos: number) => {
      if (scriptOutline.length === 0) return
      let matched = scriptOutline[0]
      for (const item of scriptOutline) {
        if (item.charOffset <= charPos) matched = item
        else break
      }
      if (matched) setActiveScrollItemId(matched.id)
    },
    [scriptOutline, setActiveScrollItemId],
  )

  const handleScriptTextareaScroll = React.useCallback(
    (e: React.UIEvent<HTMLTextAreaElement>) => {
      const el = e.currentTarget
      if (running && !isAutoScrollingRef.current) {
        const distToBottom = el.scrollHeight - el.clientHeight - el.scrollTop
        autoFollowScriptRef.current = distToBottom <= 48
      }
      if (scriptOutline.length === 0) return
      const scrollable = Math.max(1, el.scrollHeight - el.clientHeight)
      const ratio = Math.min(1, Math.max(0, el.scrollTop / scrollable))
      const approxChar = Math.round(ratio * el.value.length)
      syncOutlineHighlightByOffset(approxChar)
    },
    [running, scriptOutline.length, syncOutlineHighlightByOffset],
  )

  const handleLivePeekScroll = React.useCallback((e: React.UIEvent<HTMLPreElement>) => {
    const el = e.currentTarget
    const distToBottom = el.scrollHeight - el.clientHeight - el.scrollTop
    autoFollowLiveRef.current = distToBottom <= 36
  }, [])

  // 响应左栏剧本大纲点击跳转
  React.useEffect(() => {
    if (scrollTarget?.kind !== 'script-line' || activeTab !== 'script') return
    const el = scriptTextareaRef.current
    if (!el || typeof scrollTarget.charOffset !== 'number') return
    const pos = Math.min(scrollTarget.charOffset, el.value.length)
    el.focus()
    el.setSelectionRange(pos, pos)
    const totalChars = Math.max(1, el.value.length)
    el.scrollTop = Math.max(0, (pos / totalChars) * el.scrollHeight - 40)
    setActiveScrollItemId(scrollTarget.id)
  }, [scrollTarget, activeTab, setActiveScrollItemId])

  const assetNameMap = React.useMemo(
    () => new Map(assets.map((a) => [a.id, a])),
    [assets],
  )

  const totalShotSeconds = React.useMemo(
    () => Math.round(shots.reduce((sum, s) => sum + (Number(s.duration) || 0), 0) * 10) / 10,
    [shots],
  )
  const hasScript = Boolean(scriptText.trim())
  const hasNovelInput = Boolean(novelInput.trim())

  return (
    <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden' }}>
      {/* 单行精简顶栏：正文 / 资产卡 / 分镜 + 同步状态 + 导入导出 JSON，与正文框和底部创作坞严丝合缝对齐 */}
      <div className="jls-script-col-header">
        <div className="jls-toolbar-group" style={{ gap: 10 }}>
          <div className="jls-seg-track">
            <button
              type="button"
              className="jls-seg-tab"
              data-active={activeTab === 'script'}
              data-accent="true"
              onClick={() => onChangeTab('script')}
            >
              <span>正文</span>
              {hasScript && <span className="jls-text-xs jls-muted">{scriptText.length}字</span>}
            </button>
            <button
              type="button"
              className="jls-seg-tab"
              data-active={activeTab === 'assets'}
              data-accent="true"
              onClick={() => onChangeTab('assets')}
            >
              <span>资产卡</span>
              <span className="jls-text-xs jls-muted">{assets.length}</span>
            </button>
            <button
              type="button"
              className="jls-seg-tab"
              data-active={activeTab === 'shots'}
              data-accent="true"
              onClick={() => onChangeTab('shots')}
            >
              <span>分镜</span>
              <span className="jls-text-xs jls-muted">{shots.length}</span>
            </button>
          </div>

          <span className="jls-dot-badge">
            <span className="jls-dot" data-tone={scriptStatus.stepTone} />
            <span>{scriptStatus.stepBadge}</span>
          </span>
        </div>

        <div className="jls-toolbar-group">
          {scriptInbox}
          <button
            type="button"
            className="jls-btn-ghost"
            data-compact="true"
            onClick={onOpenJsonTool}
          >
            <IconFileCode size={14} />
            <span>导入 / 导出 JSON</span>
          </button>
        </div>
      </div>

      {/* 实时执行进度条（遵循单主色纪律：品红柔底 + 脉冲） */}
      {running && (
        <div className="jls-running-banner">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <NeonJellyPink size={22} className="jls-jelly-float" />
              <div style={{ minWidth: 0 }}>
                <div className="jls-text-md" style={{ fontWeight: 600 }}>
                  {stageBanner || '小M 正在执行创作任务…'}
                </div>
                <div className="jls-text-xs jls-muted">
                  {statusText || '等待模型返回首包…'} · 已耗时{' '}
                  <strong className="jls-mono" style={{ color: 'var(--jls-ink)' }}>{elapsedSec}s</strong>
                </div>
              </div>
            </div>

            <div className="jls-toolbar-group">
              {liveText && (
                <button
                  type="button"
                  className="jls-btn-ghost"
                  data-compact="true"
                  onClick={() => setShowLivePeek((v) => !v)}
                >
                  {showLivePeek ? '隐藏实时流' : `实时流 (${liveText.length}字)`}
                </button>
              )}
              <button type="button" className="jls-btn-danger-soft" onClick={onStop}>
                <IconPlayerStop size={14} />
                <span>停止生成</span>
              </button>
            </div>
          </div>

          {showLivePeek && liveText && (
            <pre
              ref={livePeekRef}
              onScroll={handleLivePeekScroll}
              className="jls-scroll jls-mono jls-text-sm"
              style={{
                margin: 0,
                maxHeight: 150,
                padding: '9px 11px',
                borderRadius: 9,
                background: 'var(--jls-inset)',
                border: '1px solid var(--jls-hair)',
                lineHeight: 1.55,
                color: 'var(--jls-ink-2)',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {liveText.slice(-1800)}
            </pre>
          )}
        </div>
      )}

      {/* 全局错误提示条 */}
      {error && (
        <div role="alert" className="jls-error-banner">
          {error}
        </div>
      )}

      {/* 主内容滚动区（与外层 900px 纵轴齐平） */}
      <div
        className="jls-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          padding: 0,
          display: activeTab === 'script' ? 'flex' : 'block',
          flexDirection: 'column',
        }}
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer?.types ?? []).includes('Files') || e.dataTransfer?.files?.length) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }
        }}
        onDrop={(e) => {
          if (e.dataTransfer?.files?.length) {
            e.preventDefault()
            onDropFiles(e.dataTransfer.files, inputSource)
          }
        }}
      >
        {/* 视图 1：清晰的「剧本 / 小说」双入口编剧工作区 */}
        {activeTab === 'script' && (
          <div className="jls-script-editor-shell">
            {/* 一眼看懂的素材来源切换卡（空白时舒展带说明，有内容后自动收紧不占阅读高度） */}
            <div
              className="jls-source-switch"
              data-compact={hasScript || hasNovelInput ? 'true' : undefined}
              role="tablist"
              aria-label="选择素材来源"
            >
              <button
                type="button"
                role="tab"
                className="jls-source-card"
                aria-selected={inputSource === 'script'}
                data-active={inputSource === 'script'}
                disabled={running}
                onClick={() => onChangeInputSource('script')}
              >
                <span className="jls-source-card-title">
                  <IconFileText size={15} />
                  <span>我已有剧本</span>
                  {hasScript && <span className="jls-text-xs jls-muted jls-mono">{scriptText.length}字</span>}
                </span>
                <span className="jls-source-card-desc">直接粘贴或上传分幕剧本，一键拆解资产与分镜</span>
              </button>

              <button
                type="button"
                role="tab"
                className="jls-source-card"
                aria-selected={inputSource === 'novel'}
                data-active={inputSource === 'novel'}
                disabled={running}
                onClick={() => onChangeInputSource('novel')}
              >
                <span className="jls-source-card-title">
                  <IconBook size={15} />
                  <span>我有小说 / 故事</span>
                  {hasNovelInput && <span className="jls-text-xs jls-muted jls-mono">{novelInput.length}字</span>}
                </span>
                <span className="jls-source-card-desc">粘贴或上传小说原文，AI 先自动改编成标准分幕剧本</span>
              </button>
            </div>

            {inputSource === 'novel' ? (
              /* 独立全高的小说转剧本工作卡（不再与空剧本框上下叠压，新手零困惑） */
              <div className="jls-card jls-script-editor-card">
                <div
                  style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--jls-hair)',
                    background: 'var(--jls-inset)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                    flexShrink: 0,
                  }}
                >
                  <div className="jls-toolbar-group">
                    <span className="jls-text-sm" style={{ fontWeight: 600 }}>小说原文</span>
                    <span className="jls-text-xs jls-muted">在下方控制坞选择改编技能与忠实度</span>
                  </div>

                  <div className="jls-toolbar-group">
                    <button
                      type="button"
                      className="jls-btn-ghost"
                      data-compact="true"
                      onClick={() => onTriggerUploadDoc('novel')}
                      disabled={running}
                    >
                      <IconPaperclip size={14} />
                      <span>上传文档</span>
                    </button>
                    <button
                      type="button"
                      className="jls-btn-ghost"
                      data-compact="true"
                      onClick={async () => {
                        try {
                          const clip = await navigator.clipboard.readText()
                          if (clip.trim()) onChangeNovelInput(clip)
                        } catch {
                          /* ignore */
                        }
                      }}
                      disabled={running}
                    >
                      <IconClipboard size={14} />
                      <span>粘贴</span>
                    </button>
                    {hasNovelInput && (
                      <button
                        type="button"
                        className="jls-btn-ghost"
                        data-compact="true"
                        onClick={() => onChangeNovelInput('')}
                        disabled={running}
                      >
                        <IconTrash size={14} />
                        <span>清空</span>
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  className="jls-scroll"
                  value={novelInput}
                  onChange={(e) => onChangeNovelInput(e.currentTarget.value)}
                  disabled={running}
                  placeholder={
                    '把你的小说章节、故事梗概或带货文案粘贴到这里（也可直接拖入 .docx / .txt / .md 文件）。\n\n点击右下角「开始改编成剧本」后，AI 会自动改写成标准分幕剧本，并在左侧生成完整大纲与角色表。'
                  }
                  style={{
                    flex: 1,
                    minHeight: 240,
                    width: '100%',
                    maxWidth: '100%',
                    boxSizing: 'border-box',
                    border: 0,
                    outline: 'none',
                    resize: 'none',
                    background: 'transparent',
                    color: 'var(--jls-ink)',
                    padding: '18px 24px',
                    fontSize: 'var(--jls-fs-md)',
                    lineHeight: 1.85,
                  }}
                />
              </div>
            ) : (
              /* 主编剧卡片：Flex 撑满直抵底部操作条 */
              <div className="jls-card jls-script-editor-card">
                <div
                  style={{
                    padding: '9px 14px',
                    borderBottom: '1px solid var(--jls-hair)',
                    background: 'var(--jls-inset)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 200 }}>
                    <span className="jls-text-sm jls-muted" style={{ fontWeight: 600, flexShrink: 0 }}>
                      剧集标题
                    </span>
                    <input
                      className="jls-input"
                      value={title}
                      onChange={(e) => onChangeTitle(e.currentTarget.value)}
                      placeholder="自动从剧本识别，或填写标题（如：第01集）"
                      style={{ flex: 1, minWidth: 0, height: 32, padding: '0 10px', fontWeight: 600 }}
                    />
                  </div>
                  <div className="jls-toolbar-group">
                    <button
                      type="button"
                      className="jls-btn-ghost"
                      data-compact="true"
                      onClick={() => onTriggerUploadDoc('script')}
                      disabled={running}
                    >
                      <IconPaperclip size={14} />
                      <span>上传文档</span>
                    </button>
                    <button
                      type="button"
                      className="jls-btn-ghost"
                      data-compact="true"
                      onClick={async () => {
                        try {
                          const clip = await navigator.clipboard.readText()
                          if (clip.trim()) onChangeScriptText(clip)
                        } catch {
                          /* ignore */
                        }
                      }}
                      disabled={running}
                    >
                      <IconClipboard size={14} />
                      <span>粘贴</span>
                    </button>
                    {hasScript && (
                      <button
                        type="button"
                        className="jls-btn-ghost"
                        data-compact="true"
                        onClick={() => onChangeScriptText('')}
                        disabled={running}
                      >
                        <IconTrash size={14} />
                        <span>清空</span>
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  ref={scriptTextareaRef}
                  className="jls-scroll"
                  value={scriptText}
                  onChange={(e) => {
                    if (!running) onChangeScriptText(e.currentTarget.value)
                  }}
                  onScroll={handleScriptTextareaScroll}
                  onClick={(e) => syncOutlineHighlightByOffset(e.currentTarget.selectionStart)}
                  onKeyUp={(e) => syncOutlineHighlightByOffset(e.currentTarget.selectionStart)}
                  readOnly={running}
                  placeholder={
                    '在此直接粘贴或编辑本集剧本正文（支持拖入 .docx / .txt / .md / .json 文件）。\n\n如果手头只有小说或故事原文，请先点上方「我有小说 / 故事」让 AI 改编成标准剧本。'
                  }
                  style={{
                    flex: 1,
                    minHeight: 240,
                    width: '100%',
                    maxWidth: '100%',
                    boxSizing: 'border-box',
                    border: 0,
                    outline: 'none',
                    resize: 'none',
                    background: 'transparent',
                    color: 'var(--jls-ink)',
                    padding: '18px 24px',
                    fontSize: 'var(--jls-fs-md)',
                    lineHeight: 1.85,
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* 视图 2：资产设定卡 */}
        {activeTab === 'assets' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <div className="jls-text-md" style={{ fontWeight: 600 }}>本集视觉资产清单（{assets.length} 项）</div>
                <div className="jls-text-xs jls-muted" style={{ marginTop: 2 }}>
                  核对角色、场景与道具设定后，点击底部「开始拆解」按当前资产生成分镜。
                </div>
              </div>
              <div className="jls-toolbar-group">
                <button
                  type="button"
                  className="jls-btn-ghost"
                  data-compact="true"
                  disabled={running}
                  onClick={onAddAsset}
                >
                  <IconPlus size={14} />
                  <span>新增资产</span>
                </button>
                <button
                  type="button"
                  className="jls-btn-ghost"
                  data-compact="true"
                  disabled={running || !hasScript}
                  onClick={onRunExtractAssetsOnly}
                >
                  <IconRefresh size={14} />
                  <span>重新提取</span>
                </button>
              </div>
            </div>

            {assets.length === 0 ? (
              <div className="jls-empty-stage">
                <NeonJellyPink size={36} />
                <div className="jls-text-lg">暂未提取资产清单</div>
                <div className="jls-text-sm jls-muted">
                  在「正文」准备好剧本后，点击下方按钮极速提取角色、场景与道具卡。
                </div>
                <button
                  type="button"
                  className="jls-btn-primary"
                  disabled={running || !hasScript}
                  onClick={onRunExtractAssetsOnly}
                >
                  <span>提取资产设定卡</span>
                  <IconArrowRight size={14} />
                </button>
              </div>
            ) : (
              <div className="jls-assets-grid">
                {assets.map((asset) => (
                  <div
                    key={asset.id}
                    className="jls-card"
                    style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <div className="jls-toolbar-group" style={{ gap: 6 }}>
                        <span className="jls-badge-neutral">{ROLE_LABEL[asset.role] ?? '角色'}</span>
                        <select
                          value={asset.role}
                          onChange={(e) => onUpdateAsset(asset.id, { role: e.target.value as ExtractedAssetRole })}
                          className="jls-select"
                          style={{ height: 24, padding: '0 6px', fontSize: 'var(--jls-fs-xs)' }}
                        >
                          <option value="character">角色</option>
                          <option value="scene">场景</option>
                          <option value="prop">道具</option>
                          <option value="pet">生物</option>
                        </select>
                        <select
                          value={asset.aspect}
                          onChange={(e) =>
                            onUpdateAsset(asset.id, { aspect: e.target.value as (typeof msxAspects)[number] })
                          }
                          className="jls-select"
                          style={{ height: 24, padding: '0 6px', fontSize: 'var(--jls-fs-xs)' }}
                        >
                          {msxAspects.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        className="jls-btn-icon"
                        data-size="sm"
                        onClick={() => onDeleteAsset(asset.id)}
                        title="删除该资产"
                        aria-label={`删除 ${asset.name}`}
                      >
                        <IconTrash size={13} />
                      </button>
                    </div>

                    <input
                      className="jls-input"
                      value={asset.name}
                      onChange={(e) => onUpdateAsset(asset.id, { name: e.currentTarget.value })}
                      placeholder="资产名称"
                      style={{ height: 30, padding: '0 9px', fontWeight: 600 }}
                    />

                    {asset.role === 'character' && (
                      <input
                        className="jls-input"
                        value={asset.voice}
                        onChange={(e) => onUpdateAsset(asset.id, { voice: e.currentTarget.value })}
                        placeholder="声线描述（可选，如：沉稳中年男声）"
                        style={{ height: 28, padding: '0 9px' }}
                      />
                    )}

                    <textarea
                      className="jls-textarea jls-scroll"
                      rows={4}
                      value={asset.prompt}
                      onChange={(e) => onUpdateAsset(asset.id, { prompt: e.currentTarget.value })}
                      placeholder="正向生图提示词…"
                      style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', lineHeight: 1.6, resize: 'vertical' }}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 视图 3：分镜拆解预览 */}
        {activeTab === 'shots' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              className="jls-card"
              style={{
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div className="jls-text-md" style={{ fontWeight: 600 }}>
                  共拆解 {shots.length} 条分镜 · 合计约 {totalShotSeconds} 秒
                </div>
                <div className="jls-text-xs jls-muted" style={{ marginTop: 2 }}>
                  {scriptStatus.effectiveSynced
                    ? '资产与分镜已同步至本集工作台，可直接点击右下角进入资产生图。'
                    : '拆解已完成，点击右下角同步即可写入资产生图与分镜表。'}
                </div>
              </div>
              {!scriptStatus.effectiveSynced && shots.length > 0 && (
                <div className="jls-toolbar-group">
                  <button
                    type="button"
                    className="jls-btn-ghost"
                    disabled={running}
                    onClick={onResyncToWorkbench}
                  >
                    同步到工作台
                  </button>
                </div>
              )}
            </div>

            {selfCheck && (
              <div className="jls-card jls-text-sm" style={{ padding: '10px 14px', lineHeight: 1.65, background: 'var(--jls-inset)' }}>
                <strong style={{ color: 'var(--jls-ink)' }}>排期复核：</strong>
                <span className="jls-muted">{selfCheck}</span>
              </div>
            )}

            {shots.length === 0 ? (
              <div className="jls-empty-stage">
                <NeonJellyPink size={36} />
                <div className="jls-text-lg">暂未生成分镜条目</div>
                <div className="jls-text-sm jls-muted">
                  在「正文」输入剧本后，通过底部操作条选择漫剧版或带货版一键拆解。
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {shots.map((shot, idx) => {
                  const expanded = Boolean(expandedShotIds[shot.id])
                  const isLong = shot.prompt.length > 220
                  return (
                    <div
                      key={shot.id}
                      className="jls-card"
                      style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <div className="jls-toolbar-group">
                          <span className="jls-badge-neutral jls-mono">#{String(idx + 1).padStart(2, '0')}</span>
                          <span className="jls-text-md" style={{ fontWeight: 600 }}>{shot.label}</span>
                          <span className="jls-text-xs jls-muted jls-mono">{shot.duration}s</span>
                        </div>
                        {shot.referenceIds.length > 0 && (
                          <div className="jls-toolbar-group" style={{ gap: 4 }}>
                            {shot.referenceIds.map((refId) => {
                              const refAsset = assetNameMap.get(refId)
                              return (
                                <span key={refId} className="jls-badge-neutral">
                                  @{refAsset?.name || refId}
                                </span>
                              )
                            })}
                          </div>
                        )}
                      </div>

                      <div className="jls-text-md" style={{ lineHeight: 1.7, color: 'var(--jls-ink-2)', whiteSpace: 'pre-wrap' }}>
                        {expanded || !isLong ? shot.prompt : `${shot.prompt.slice(0, 220)}…`}
                      </div>

                      {isLong && (
                        <div>
                          <button
                            type="button"
                            className="jls-link-btn jls-text-xs"
                            onClick={() =>
                              setExpandedShotIds((prev) => ({ ...prev, [shot.id]: !prev[shot.id] }))
                            }
                          >
                            {expanded ? <IconChevronUp size={13} /> : <IconChevronDown size={13} />}
                            <span>{expanded ? '收起提示词' : '展开完整提示词'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
