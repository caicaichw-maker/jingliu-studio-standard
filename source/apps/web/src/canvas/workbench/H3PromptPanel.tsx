import React from 'react'
import { Alert, Button, Group, Text, Textarea } from '@mantine/core'
import { IconBrain, IconX } from '@tabler/icons-react'
import { useH3PromptWork, h3PromptVersions, requestH3PromptAdaptation, applyH3PromptVersion, setH3PromptCandidate } from './h3PromptClient'
import './h3Prompt.css'
import { H3AudioReferenceFields } from './H3AudioReferenceFields'

export function H3PromptPanel({ nodeId, data, scopeKey, disabled, showAction = false, onApplied }: { nodeId: string; data: Record<string, unknown>; scopeKey: string; disabled: boolean; showAction?: boolean; onApplied?: (prompt: string) => void }): JSX.Element {
  const key = `${scopeKey}:${nodeId}`, busy = useH3PromptWork(state => Boolean(state.busy[key])), error = useH3PromptWork(state => state.errors[key] || '')
  const notice = useH3PromptWork(state => state.notices[key] || '')
  const [localError, setLocalError] = React.useState('')
  const versions = h3PromptVersions(data), candidate = versions.find(version => version.id === data.h3PromptCandidateId)
  const active = versions.find(version => version.id === data.h3PromptAppliedId)
  return <div className="h3-prompt-panel nodrag nowheel">
    <H3AudioReferenceFields nodeId={nodeId} data={data} disabled={disabled || busy}/>
    {!candidate && !busy && <Text className="h3-prompt-help" size="xs" c="dimmed">使用miim当前选择的看图推理模型，只生成候选提示词。</Text>}
    {showAction && <Button className="h3-prompt-action" size="xs" variant="subtle" leftSection={busy ? <IconX size={15}/> : <IconBrain className="h3-prompt-action-icon" size={15}/>} disabled={disabled} aria-busy={busy} onClick={() => { void requestH3PromptAdaptation(nodeId) }}>{busy ? '取消 H3 适配' : '智能适配 H3'}</Button>}
    {busy && <Text className="h3-prompt-working" size="xs" role="status">正在适配 H3，再次点击适配按钮可取消，原稿保留…</Text>}
    {!busy && notice && <Text size="xs" c="dimmed" role="status">{notice}</Text>}
    {!busy && !candidate && versions.length > 0 && <Text size="xs" c="dimmed">候选稿保存在下方「H3 适配记录」，可随时重新查看。</Text>}
    {(error || localError) && <Alert className="h3-prompt-error" color="red" role="alert">{localError || error}</Alert>}
    {candidate && <details className="h3-prompt-candidate" open>
      <summary className="h3-prompt-summary">H3 候选稿 · 尚未采用</summary>
      <Textarea className="h3-prompt-preview" aria-label="H3 英文候选稿" readOnly value={candidate.prompt} minRows={6} maxRows={14} autosize/>
      <Text className="h3-prompt-check" size="xs">{candidate.selfCheck}</Text>
      {candidate.warnings.map((warning, index) => <Text className="h3-prompt-warning" size="xs" key={index}>{warning}</Text>)}
      <Group className="h3-prompt-actions" gap="xs"><Button className="h3-prompt-apply" size="xs" disabled={disabled || busy} onClick={() => { try { applyH3PromptVersion(nodeId, candidate); setLocalError(''); onApplied?.(candidate.prompt) } catch (cause: unknown) { setLocalError(cause instanceof Error ? cause.message : String(cause)) } }}>采用 H3 稿</Button><Button className="h3-prompt-dismiss" size="xs" variant="subtle" disabled={disabled || busy} onClick={() => setH3PromptCandidate(nodeId, null)}>保留当前稿</Button></Group>
    </details>}
    {active && <details className="h3-prompt-source"><summary className="h3-prompt-summary">查看适配前原稿</summary><pre className="h3-prompt-original">{active.sourcePrompt}</pre></details>}
    {versions.length > 0 && <details className="h3-prompt-history"><summary className="h3-prompt-summary">H3 适配记录 · {versions.length}</summary>{versions.map(version => <details className="h3-prompt-history-item" key={version.id}><summary className="h3-prompt-summary">{new Date(version.createdAt).toLocaleString()} · {version.modelKey}</summary><Button size="xs" variant="subtle" disabled={disabled || busy} onClick={() => { setLocalError(''); setH3PromptCandidate(nodeId, version.id) }}>查看候选稿</Button><pre className="h3-prompt-original">{version.sourcePrompt}</pre><pre className="h3-prompt-original">{version.prompt}</pre></details>)}</details>}
  </div>
}
