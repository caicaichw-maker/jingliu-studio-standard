import { useEffect, useState } from 'react'
import type { DoubaoGenerationDraft } from '../../../ui/doubao/doubaoNodeDraft'
import type { ModelConnection } from '../../../ui/local-models/modelConnectionsApi'
import { buildDoubaoSubmissionText, splitDoubaoReferenceLegend } from '../../../../../../packages/schemas/doubao-submission-text'
import { ReferencePreview } from './ReferencePreview'
import { StudioImageLightbox, type StudioLightboxImage } from '../../../workbench-studio/StudioImageLightbox'
import { ShotReferenceCaptionsModal } from '../../../workbench-studio/ShotReferenceCaptionsModal'
import { useStudioStore } from '../../../workbench-studio/studioStore'
import { useRFStore } from '../../store'
import { currentDoubaoCanvasScope } from '../../../ui/doubao/doubaoCanvasScope'
import { toast } from '../../../ui/toast'
import {
  adaptH3PromptForStudio,
  cancelStudioH3Adaptation,
  inspectStudioH3PromptStatus,
  updateShotH3Resolution,
  updateStudioH3PromptText,
  useH3PromptWork,
} from '../h3PromptClient'
import { IconBrain, IconChevronDown, IconCrosshair, IconPencil, IconPhoto, IconTextCaption, IconX, IconZoomIn } from '@tabler/icons-react'

export function ShotInputs({
  shotId,
  shotTitle,
  draft,
  rawPrompt,
  onLocate,
  nodeIds,
  embeddedInWorkbench = false,
  h3Connection = null,
  h3ScopeKey = '',
  h3PreferredResolution,
  onChangeH3PreferredResolution,
  disabled = false,
}: {
  shotId?: string
  shotTitle?: string
  draft: DoubaoGenerationDraft | null
  rawPrompt: string
  onLocate: (id: string) => void
  nodeIds: ReadonlySet<string>
  embeddedInWorkbench?: boolean
  h3Connection?: ModelConnection | null
  h3ScopeKey?: string
  h3PreferredResolution?: string
  onChangeH3PreferredResolution?: (resolution: string) => void
  disabled?: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const [allReferences, setAllReferences] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const [copied, setCopied] = useState(false)
  const [h3Copied, setH3Copied] = useState(false)
  const [h3Expanded, setH3Expanded] = useState(false)
  const [h3Editing, setH3Editing] = useState(false)
  const [h3DraftText, setH3DraftText] = useState('')
  const [h3LocalError, setH3LocalError] = useState('')
  const [lightboxImage, setLightboxImage] = useState<StudioLightboxImage | null>(null)
  const [captionFocusKey, setCaptionFocusKey] = useState<string | null | undefined>(undefined)

  const shotNode = useRFStore((state) => (shotId ? state.nodes.find((n) => n.id === shotId) : undefined))
  const h3WorkKey = h3ScopeKey && shotId ? `${h3ScopeKey}:${shotId}` : ''
  const h3Busy = useH3PromptWork((state) => (h3WorkKey ? Boolean(state.busy[h3WorkKey]) : false))
  const h3Error = useH3PromptWork((state) => (h3WorkKey ? state.errors[h3WorkKey] || '' : ''))
  const h3Notice = useH3PromptWork((state) => (h3WorkKey ? state.notices[h3WorkKey] || '' : ''))

  useEffect(() => {
    setH3Editing(false)
    setH3DraftText('')
    setH3LocalError('')
  }, [shotId, h3Connection?.id])

  const h3Status = h3Connection && shotId && shotNode
    ? inspectStudioH3PromptStatus(shotId, h3Connection, h3PreferredResolution)
    : null
  const h3DisplayVersion = h3Status?.matched ?? h3Status?.latestForModel ?? null

  async function handlePreAdaptH3() {
    if (!shotId || !h3Connection) return
    if (h3Busy) {
      cancelStudioH3Adaptation(shotId)
      return
    }
    setH3LocalError('')
    try {
      const res = await adaptH3PromptForStudio(shotId, h3Connection, {
        force: Boolean(h3Status?.matched),
        preferredResolution: h3Status?.resolution ?? h3PreferredResolution,
      })
      setH3Expanded(true)
      toast(res.fromCache ? '已命中 H3 英文稿缓存' : 'H3 英文提示词已生成（中文原稿保留）', 'success')
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') return
      const msg = cause instanceof Error ? cause.message : String(cause)
      setH3LocalError(msg)
    }
  }

  function handleSelectH3Resolution(res: string) {
    if (!shotId) return
    updateShotH3Resolution(shotId, res)
    onChangeH3PreferredResolution?.(res)
  }

  function copyH3Prompt() {
    const text = h3DisplayVersion?.prompt || ''
    if (!text) return
    void navigator.clipboard?.writeText(text).then(() => {
      setH3Copied(true)
      setTimeout(() => setH3Copied(false), 1600)
    })
  }

  function startEditH3Prompt() {
    if (!h3DisplayVersion) return
    setH3DraftText(h3DisplayVersion.prompt)
    setH3Editing(true)
    setH3Expanded(true)
    setH3LocalError('')
  }

  function saveEditH3Prompt() {
    if (!shotId || !h3DisplayVersion) return
    try {
      updateStudioH3PromptText(shotId, h3DisplayVersion.id, h3DraftText)
      setH3Editing(false)
      setH3LocalError('')
      toast('H3 英文提示词已保存（中文原稿不受影响）', 'success')
    } catch (cause) {
      setH3LocalError(cause instanceof Error ? cause.message : String(cause))
    }
  }
  const refs = draft?.references ?? []
  // 展示完整发给豆包的提示词正文（含画质与声音要求），做到所见即所发
  const body = draft
    ? splitDoubaoReferenceLegend(
        buildDoubaoSubmissionText(
          draft.submissionPrompt ?? draft.editorPrompt ?? draft.prompt,
          refs,
          draft.referenceMentions,
        ),
      ).body
    : rawPrompt
  const initialRefCount = embeddedInWorkbench ? 6 : 4
  const doubaoScope = currentDoubaoCanvasScope()
  const modalScope = doubaoScope
    ? {
        projectId: doubaoScope.projectId,
        flowId: doubaoScope.canvasId,
        ...(doubaoScope.kind === 'chapter' ? { chapterId: doubaoScope.canvasId } : {}),
      }
    : null

  function copyPrompt() {
    if (!body) return
    void navigator.clipboard?.writeText(body).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    })
  }

  function openShotPromptEdit() {
    if (!shotId) return
    const node = useRFStore.getState().nodes.find((n) => n.id === shotId)
    const data = (node?.data as Record<string, unknown> | undefined) ?? {}
    useStudioStore.getState().openPromptEditor({
      nodeId: shotId,
      kind: 'shot',
      title: shotTitle || (typeof data.label === 'string' ? data.label : '当前分镜'),
      prompt: body,
      previewImageUrl: typeof data.videoThumbnailUrl === 'string' ? data.videoThumbnailUrl : null,
    })
  }

  return <div className="dw-inputs">
    {h3Connection && h3Status && (
      <details open className="dw-h3-section">
        <summary>
          <IconBrain size={16}/>
          H3 规格与英文稿
          <small className="dw-h3-badge" data-state={h3Busy ? 'busy' : h3Status.matched ? 'ready' : h3Status.isStale ? 'stale' : 'auto'}>
            {h3Busy ? '转写中…' : h3Status.matched ? '已适配' : h3Status.isStale ? '原稿已变' : '发前自动转'}
          </small>
          <IconChevronDown className="dw-section-chevron" size={14}/>
        </summary>
        <div className="dw-h3-box">
          <div className="dw-h3-spec-row">
            <span className="dw-h3-spec-label">分辨率</span>
            <div className="dw-h3-res-group" role="group" aria-label="H3 输出分辨率">
              {h3Status.resolutions.map((res) => (
                <button
                  key={res}
                  type="button"
                  className="dw-h3-res-pill"
                  aria-pressed={h3Status.resolution === res}
                  disabled={disabled || h3Busy}
                  onClick={() => handleSelectH3Resolution(res)}
                >
                  {res}
                </button>
              ))}
            </div>
            <span className="dw-h3-spec-meta">{h3Status.ratio} · {h3Status.duration}s</span>
          </div>
          {h3Status.issue && <p className="dw-h3-alert" role="alert">{h3Status.issue}</p>}
          {(h3LocalError || h3Error) && <p className="dw-h3-alert" role="alert">{h3LocalError || h3Error}</p>}
          {!h3Busy && !h3LocalError && !h3Error && h3Notice && <p className="dw-h3-notice">{h3Notice}</p>}
          <div className="dw-prompt-card dw-h3-prompt-card">
            <div className="dw-prompt-card-head">
              <span>{h3Status.matched ? '已就绪 · 中文原稿保留' : h3Status.isStale ? '原稿/参考图已变 · 发送时重转' : '点「生成」将自动转英文'}</span>
              <div className="dw-prompt-tools">
                <button
                  type="button"
                  className="dw-mini-pill dw-h3-action-pill"
                  data-busy={h3Busy ? 'true' : undefined}
                  disabled={disabled || (!h3Busy && Boolean(h3Status.issue))}
                  onClick={() => void handlePreAdaptH3()}
                  title={h3Busy ? '取消本次 H3 英文提示词转写' : '提前把当前分镜转为 H3 英文 6 段格式以便检查或修改'}
                >
                  {h3Busy ? <><IconX size={11}/>取消</> : h3Status.matched ? '重转' : '预转 H3'}
                </button>
                {h3DisplayVersion && !h3Editing && (
                  <>
                    <button type="button" className="dw-mini-pill" disabled={disabled || h3Busy} onClick={startEditH3Prompt}>编辑</button>
                    <button type="button" className="dw-mini-pill" onClick={copyH3Prompt}>{h3Copied ? '已复制' : '复制'}</button>
                    <button type="button" className="dw-mini-pill" aria-expanded={h3Expanded} onClick={() => setH3Expanded((v) => !v)}>{h3Expanded ? '收起' : '展开'}</button>
                  </>
                )}
              </div>
            </div>
            {h3Editing ? (
              <div className="dw-h3-editor">
                <textarea
                  className="dw-h3-textarea"
                  value={h3DraftText}
                  onChange={(e) => setH3DraftText(e.target.value)}
                  rows={8}
                  aria-label="编辑 H3 英文提示词"
                />
                <div className="dw-h3-editor-actions">
                  <button type="button" className="dw-mini-pill dw-h3-save-pill" onClick={saveEditH3Prompt}>保存英文稿</button>
                  <button type="button" className="dw-mini-pill" onClick={() => { setH3Editing(false); setH3LocalError('') }}>取消</button>
                </div>
              </div>
            ) : h3DisplayVersion ? (
              <p className="dw-input-prompt dw-h3-prompt-body" data-expanded={h3Expanded} data-stale={h3Status.isStale ? 'true' : undefined}>
                {h3DisplayVersion.prompt}
              </p>
            ) : (
              <p className="dw-h3-empty-hint">
                {h3Busy
                  ? '正在调用看图模型将中文分镜与参考图转为 H3 英文格式，中文原稿不会被修改…'
                  : '平时无需手动点，直接点「生成所选」即可自动转英文并缓存；想先审英文稿可点右上角「预转 H3」。'}
              </p>
            )}
          </div>
        </div>
      </details>
    )}
    <details open><summary><IconPhoto size={17}/>本镜引用 <small>{refs.length} 张参考图</small>{embeddedInWorkbench && shotId && refs.length > 0 && <button type="button" className="dw-mini-pill dw-summary-action" onClick={(e)=>{e.preventDefault();e.stopPropagation();setCaptionFocusKey(null)}} title="编辑发送给豆包的图片1~图N名称与用途"><IconPencil size={11}/>改图名/用途</button>}<IconChevronDown className="dw-section-chevron" size={14}/></summary>
      <div className="dw-reference-sheet" data-studio-thumbs={embeddedInWorkbench ? 'true' : undefined}>
      {(allReferences ? refs : refs.slice(0, initialRefCount)).map((ref,index)=>{
        const caption=draft?.referenceCaptions?.[index]
        const source=draft?.editorReferences?.find(r=>r.url===ref.url && nodeIds.has(r.token))?.token ?? caption?.key
        const name=caption?.name || ref.name
        const indexTag=`#${String(index+1).padStart(2,'0')}`
        if (embeddedInWorkbench) {
          const subtitle = caption?.usage && !/^v\d+$/i.test(caption.usage.trim()) ? caption.usage : undefined
          return <button
            key={ref.url}
            type="button"
            className="dw-studio-ref-tile"
            data-highlight={highlight===index+1}
            aria-label={`放大查看参考图 ${indexTag}：${name}`}
            title={[`${indexTag} ${name}`, subtitle ? `用途：${subtitle}` : '', '点击放大查看高清原图'].filter(Boolean).join('\n')}
            onClick={()=>setLightboxImage({ url: ref.url, title: `${indexTag} · ${name}`, ...(subtitle ? { subtitle } : {}) })}
          >
            <span className="dw-studio-ref-frame">
              <img src={ref.url} alt={name} loading="lazy"/>
              <span className="dw-studio-ref-index" aria-label={'图 '+(index+1)}>{indexTag}</span>
              <span className="dw-studio-ref-zoom" aria-hidden="true"><IconZoomIn size={13}/></span>
            </span>
            <span className="dw-studio-ref-name">{name}</span>
          </button>
        }
        return <div key={ref.url} className="dw-input-ref" data-highlight={highlight===index+1}>
          <ReferencePreview {...ref}/><div><small aria-label={'图 '+(index+1)}>{indexTag}</small><strong title={name}>{name}</strong>{caption?.usage && <p title={caption.usage}>{caption.usage}</p>}</div>
          {source && nodeIds.has(source) && <button className="dw-ref-locate" type="button" title={`定位素材：${name}`} aria-label={`定位素材：${name}`} onClick={()=>onLocate(source)}><IconCrosshair size={15}/></button>}
        </div>
      })}
      </div>
      {refs.length>initialRefCount && <button className="dw-more-refs" type="button" aria-expanded={allReferences} onClick={()=>setAllReferences(!allReferences)}>
        {allReferences?'收起其余参考图':`展开其余 ${refs.length-initialRefCount} 张参考图`}
      </button>}
      {draft?.videos?.map(v=><div key={v.url} className="dw-input-ref"><video src={v.url} preload="none" controls aria-label={v.name}/><span>参考视频 · {v.name}</span></div>)}
      {!refs.length && !draft?.videos?.length && <p>{draft?'本镜没有参考素材。':'参考素材暂不可用。'}</p>}
    </details>
    <details open><summary><IconTextCaption size={17}/>{embeddedInWorkbench ? '当前分镜提示词' : '当前画布提示词'}<IconChevronDown className="dw-section-chevron" size={14}/></summary>
      <div className="dw-prompt-card">
        <div className="dw-prompt-card-head">
          <span>{embeddedInWorkbench ? '同步自分镜总览' : '只读同步'}</span>
          <div className="dw-prompt-tools">
            {embeddedInWorkbench && shotId && <button type="button" className="dw-mini-pill" onClick={openShotPromptEdit}>编辑</button>}
            {body && <button type="button" className="dw-mini-pill" onClick={copyPrompt}>{copied?'已复制':'复制'}</button>}
            {body && <button type="button" className="dw-mini-pill" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'收起':'展开'}</button>}
          </div>
        </div>
        <p className="dw-input-prompt" data-expanded={expanded}>{body ? body.split(/((?:图片|图)\s*\d+)/g).map((part,i)=>{
          const match=/^(?:图片|图)\s*(\d+)$/.exec(part)
          return match && refs[Number(match[1])-1] ? <mark key={i} onMouseEnter={()=>setHighlight(Number(match[1]))} onMouseLeave={()=>setHighlight(0)}>{part}</mark> : part
        }) : '尚未填写提示词。'}</p>
      </div>
    </details>
    <StudioImageLightbox image={lightboxImage} onClose={()=>setLightboxImage(null)}/>
    {embeddedInWorkbench && shotId && captionFocusKey !== undefined && (
      <ShotReferenceCaptionsModal
        shotId={shotId}
        shotTitle={shotTitle}
        focusKey={captionFocusKey ?? null}
        scope={modalScope}
        onClose={() => setCaptionFocusKey(undefined)}
        onNotify={(msg, tone) => toast(msg, tone === 'warn' ? 'error' : tone === 'success' ? 'success' : 'info')}
      />
    )}
  </div>
}
