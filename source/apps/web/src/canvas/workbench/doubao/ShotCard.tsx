import { useEffect, useRef, useState } from 'react'
import { IconArrowUpRight, IconBolt, IconCheck, IconChevronDown, IconHistory, IconMovie, IconPlayerPlay } from '@tabler/icons-react'
import type { WorkbenchItem } from '../workbenchModel'
import type { DoubaoTransfer } from '../../../ui/doubao/doubaoApi'
import type { DoubaoGenerationDraft } from '../../../ui/doubao/doubaoNodeDraft'
import type { ModelConnection } from '../../../ui/local-models/modelConnectionsApi'
import { ShotInputs } from './ShotInputs'
import { ShotProgress } from './ShotGenerationEffect'
import { ShotTaskActions, type ShotTaskHandler } from './ShotTaskActions'
import { ShotTaskHistory } from './ShotTaskHistory'
import { safelyUnsent, shotExecutionState, shotProgress } from './shotTaskState'
import { splitShotTitle } from './shotScenes'
import type { ResolveChannel } from './VersionReview'
import { retryAdvice } from './generationPlan'
import { ShotVideoVersions } from './ShotVideoVersions'
import './shotCards.css'
import './shotGeneration.css'

export type ShotChannelOption = {
  value: string
  label: string
  kind: 'doubao' | 'api'
}

type Props = {
  item: WorkbenchItem
  number: number
  receipt?: DoubaoTransfer
  history?: readonly DoubaoTransfer[]
  problem: string
  draft: DoubaoGenerationDraft | null
  rawPrompt: string
  nodeIds: ReadonlySet<string>
  modelNotice?: string
  onViewTask: (id:string)=>void
  onEdit: (id:string)=>void
  embeddedInWorkbench?: boolean
  onGoToShots?: (shotId?: string)=>void
  onLocate?: ()=>void
  onAction: ShotTaskHandler
  resolveChannel?: ResolveChannel
  dispatching?: boolean
  onGenerate?: ()=>void
  onRegenerate?: (channelValue?: string)=>void
  channelOptions?: readonly ShotChannelOption[]
  selectedChannel?: string
  highlightGenerate: boolean
  h3Connection?: ModelConnection | null
  h3ScopeKey?: string
  h3PreferredResolution?: string
  onChangeH3PreferredResolution?: (resolution: string) => void
  apiRunning?: { connectionName: string; phase: 'adapting' | 'generating'; detail: string } | null
  externalTaskId?: string
}

function RegenerateShot({
  onConfirm,
  channelOptions,
  selectedChannel,
}: {
  onConfirm: (channelValue?: string) => void
  channelOptions?: readonly ShotChannelOption[]
  selectedChannel?: string
}) {
  const [confirming, setConfirming] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [pendingChannel, setPendingChannel] = useState<string | undefined>(undefined)
  const splitRef = useRef<HTMLDivElement>(null)

  const hasChannels = Boolean(channelOptions && channelOptions.length > 0)
  const activeOption = channelOptions?.find((opt) => opt.value === selectedChannel) ?? channelOptions?.[0]
  const chosenOption = channelOptions?.find((opt) => opt.value === (pendingChannel ?? selectedChannel)) ?? activeOption

  useEffect(() => {
    if (!menuOpen) return
    const owner = splitRef.current?.ownerDocument
    const onPointerDown = (event: PointerEvent) => {
      if (!splitRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    owner?.addEventListener('pointerdown', onPointerDown, true)
    owner?.addEventListener('keydown', onKeyDown, true)
    return () => {
      owner?.removeEventListener('pointerdown', onPointerDown, true)
      owner?.removeEventListener('keydown', onKeyDown, true)
    }
  }, [menuOpen])

  if (confirming) {
    return (
      <div className="dw-shot-task-actions">
        <p className="dw-shot-task-feedback">
          {chosenOption
            ? `将使用「${chosenOption.label}」重新提交这一镜，原视频保留在版本记录中。`
            : '仅重新提交这一镜，原视频保留在版本记录中。'}
        </p>
        <button
          type="button"
          className="dw-shot-task-primary"
          onClick={() => {
            const targetChannel = pendingChannel
            setConfirming(false)
            setPendingChannel(undefined)
            onConfirm(targetChannel)
          }}
        >
          确认重做
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirming(false)
            setPendingChannel(undefined)
          }}
        >
          取消
        </button>
      </div>
    )
  }

  if (!hasChannels) {
    return (
      <div className="dw-shot-task-actions">
        <button type="button" onClick={() => setConfirming(true)}>重新生成</button>
      </div>
    )
  }

  return (
    <div className="dw-shot-task-actions">
      <div className="dw-regen-split" ref={splitRef}>
        <button
          type="button"
          className="dw-regen-main"
          title={activeOption ? `使用当前通道「${activeOption.label}」重新生成` : '重新生成'}
          onClick={() => {
            setMenuOpen(false)
            setPendingChannel(selectedChannel)
            setConfirming(true)
          }}
        >
          重新生成
        </button>
        <button
          type="button"
          className="dw-regen-caret"
          aria-label="选择重新生成模型"
          title="切换其他模型重新生成此镜"
          aria-haspopup="listbox"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <IconChevronDown size={13} aria-hidden="true" />
        </button>
        {menuOpen && (
          <div className="dw-regen-menu dw-select-list" role="listbox" aria-label="选择重新生成模型">
            {channelOptions!.map((option) => {
              const isCurrent = option.value === (selectedChannel ?? activeOption?.value)
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isCurrent}
                  className="dw-regen-menu-item"
                  data-kind={option.kind}
                  onClick={() => {
                    setMenuOpen(false)
                    setPendingChannel(option.value)
                    setConfirming(true)
                  }}
                >
                  <span className="dw-regen-menu-icon" aria-hidden="true">
                    {option.kind === 'api' ? <IconBolt size={13} /> : <IconMovie size={13} />}
                  </span>
                  <span className="dw-regen-menu-label" title={option.label}>{option.label}</span>
                  {isCurrent && <IconCheck size={13} className="dw-regen-menu-check" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function formatExternalTaskBadge(taskId: string | undefined): string {
  const raw = typeof taskId === 'string' ? taskId.trim() : ''
  if (!raw) return ''
  const parts = raw.split('.')
  if (parts[0] === 'localvideo' && parts.length >= 3 && typeof atob === 'function') {
    try {
      const decoded = atob(parts.slice(2).join('.'))
      if (/^[A-Za-z0-9_-]{6,64}$/.test(decoded)) return decoded
    } catch {
      /* ignore */
    }
  }
  return raw.length > 28 ? `${raw.slice(0, 14)}…${raw.slice(-8)}` : raw
}

export function ShotCard({item, number, receipt, history=[], problem, draft, rawPrompt, nodeIds, modelNotice, onAction, onEdit, embeddedInWorkbench=false, onGoToShots, onViewTask, resolveChannel, dispatching, onGenerate, onRegenerate, channelOptions, selectedChannel, highlightGenerate, h3Connection=null, h3ScopeKey='', h3PreferredResolution, onChangeH3PreferredResolution, apiRunning=null, externalTaskId}:Props) {
  const [showHistory,setShowHistory]=useState(false)
  const baseExecution=shotExecutionState(item,receipt,problem)
  const cloudTaskId=formatExternalTaskBadge(externalTaskId)
  const execution=apiRunning
    ? {
        status:'running' as const,
        label:apiRunning.phase==='adapting'?'适配 H3':'云端生成中',
        detail:cloudTaskId && apiRunning.phase==='generating'
          ? `已提交至 ${apiRunning.connectionName} 云端生成中（任务 ${cloudTaskId}），完成后将自动回填。`
          : apiRunning.detail,
      }
    : baseExecution
  const progress=execution.label==='生成中'?shotProgress(receipt):null
  const {scene,segment,title}=splitShotTitle(item.label)
  const running=execution.status==='running'
  const entries=receipt?[receipt,...history]:history
  const unsent=receipt?.phase==='error'&&!receipt.acknowledged&&safelyUnsent(receipt)
  const failedReceipt=receipt&&(receipt.phase==='error'||receipt.phase==='timeout')
  return <article className="dw-shot dw-shot-card dw-inspector" data-state={execution.status} aria-label={`详情：${item.label}`}>
    {(!embeddedInWorkbench || draft || modelNotice || (!running && receipt?.accountName)) && <header className="dw-inspector-heading">
      {!embeddedInWorkbench && <div className="dw-inspector-index">
        <small aria-label={'分镜 '+number}>#{String(number).padStart(2,'0')}</small>
        {!running && <span className="dw-card-status">{execution.label}</span>}
        {scene && <span className="dw-inspector-scene">{scene}{segment}</span>}
        <button className="dw-locate-shot" type="button" onClick={()=>onEdit(item.id)} title="在画布中定位并修改此分镜"><IconArrowUpRight size={13}/>去画布改</button>
      </div>}
      {!embeddedInWorkbench && <h3>{title}</h3>}
      {(draft || modelNotice || (!running && receipt?.accountName)) && <div className="dw-specs">
        {draft && <><span>画幅 {draft.ratio}</span><span>目标 {draft.duration} 秒</span></>}
        {modelNotice && <span className="dw-spec-muted">{modelNotice}</span>}
        {!running && receipt?.accountName && <span className="dw-spec-muted">账号 {receipt.accountName}</span>}
      </div>}
    </header>}
    {running && <div className="dw-execution-panel">
      <ShotProgress value={progress} label={execution.label}/>
      {receipt?.accountName && <span className="dw-run-account">{receipt.accountName}</span>}
      {execution.detail && <p className="dw-execution-detail">{execution.detail}</p>}
    </div>}
    <div className="dw-inspector-task">
      <div className="dw-inspector-tools">
        {receipt && <ShotTaskActions key={receipt.id} task={receipt} onAction={onAction}/>}
        {onGenerate && <button className={highlightGenerate?'dw-cta':''} type="button" onClick={onGenerate}><IconPlayerPlay size={14}/>生成这一镜</button>}
        {onRegenerate && <RegenerateShot onConfirm={onRegenerate} channelOptions={channelOptions} selectedChannel={selectedChannel}/>}
        <button type="button" aria-label={`任务记录：${item.label}`} aria-expanded={showHistory} onClick={()=>setShowHistory(!showHistory)}><IconHistory size={15}/>任务记录 · {entries.length}</button>
      </div>
      {unsent && <p className="dw-inspector-hint">未点击生成，不占本机次数。</p>}
      {!running && execution.detail && (execution.status==='error'&&failedReceipt
        ? <details className="dw-inspector-diagnostic"><summary>失败详情</summary><p>{execution.detail}</p></details>
        : <p className="dw-inspector-hint">{execution.detail}</p>)}
      {execution.status === 'error' && <p className="dw-inspector-hint">{receipt?.localVideo && !receipt.video ? '本机已有原片，请先重试回填。' : retryAdvice(execution.detail || problem)}</p>}
      {showHistory && <ShotTaskHistory tasks={entries} onViewTask={onViewTask} onAction={onAction}/>}
    </div>
    <ShotVideoVersions resolve={resolveChannel} pending={running || dispatching} nodeId={item.id} fallbackLabel={item.label}/>
    <ShotInputs
      shotId={item.id}
      shotTitle={title}
      draft={draft}
      rawPrompt={rawPrompt}
      nodeIds={nodeIds}
      onLocate={onEdit}
      embeddedInWorkbench={embeddedInWorkbench}
      h3Connection={h3Connection}
      h3ScopeKey={h3ScopeKey}
      h3PreferredResolution={h3PreferredResolution}
      onChangeH3PreferredResolution={onChangeH3PreferredResolution}
      disabled={running}
    />
  </article>
}
