import React from 'react'
import { Button, Checkbox, Group, Select, Stack, Textarea } from '@mantine/core'
import { useRFStore } from '../../canvas/store'
import type { DoubaoReference, DoubaoTarget } from './doubaoApi'
import { useDoubao, doubaoState } from './useDoubao'
import { validateDoubaoDraft, type DoubaoGenerationDraft } from './doubaoNodeDraft'
import { DOUBAO_AUTO_ACCOUNT, effectiveDoubaoAccountSelection, submissionAccount } from './doubaoAccountSelection'
import { DOUBAO_RATIOS, DOUBAO_DURATIONS, DOUBAO_VIDEO_MODEL_NAME } from './doubaoVideoModel'
import { doubaoReferenceNameForNode } from './doubaoReferenceNames'
import { pickPrimaryImageFromNode } from '../../canvas/nodes/taskNode/upstreamReferences'

function selectedReferences(): DoubaoReference[] {
  return useRFStore.getState().nodes.filter(node => node.selected).flatMap(node => {
    const url = pickPrimaryImageFromNode(node)
    return url ? [{ name: doubaoReferenceNameForNode(node) || '参考图', type: 'reference' as const, url }] : []
  })
}
export function DoubaoGeneration({ projectId, prepareTarget, initialDraft, targetLabel, onEnqueued }: {
  projectId: string; prepareTarget: (draft: DoubaoGenerationDraft) => Promise<DoubaoTarget>
  initialDraft?: DoubaoGenerationDraft; targetLabel?: string
  onEnqueued?: (id: string, draft: DoubaoGenerationDraft) => void
}): JSX.Element {
  const { status, connected, busy, selectedByProject } = useDoubao()
  const [prompt, setPrompt] = React.useState(initialDraft?.prompt || '')
  const [duration, setDuration] = React.useState(String(initialDraft?.duration ?? 15))
  const [ratio, setRatio] = React.useState(initialDraft?.ratio || '16:9')
  const [references, setReferences] = React.useState<DoubaoReference[]>(() => initialDraft?.references || selectedReferences())
  const [excluded,setExcluded]=React.useState<Set<string>>(()=>new Set())
  const activeReferences=references.filter(r=>!excluded.has(r.url))
  const [message, setMessage] = React.useState('')
  const [submitted, setSubmitted] = React.useState(false)
  const mounted = React.useRef(true)
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const accountId = effectiveDoubaoAccountSelection(selectedByProject[projectId])
  const account = status?.accounts.find(item => item.id === accountId)
  const automatic = accountId === DOUBAO_AUTO_ACCOUNT
  const accountReady = automatic || (account?.enabled && ['ready', 'standby'].includes(account.status))
  const move = (index: number, offset: number): void => setReferences(values => {
    const next = [...values], other = index + offset
    if (other < 0 || other >= next.length) return values
    ;[next[index], next[other]] = [next[other], next[index]]
    return next
  })
  return <Stack className="db-generation" gap="md">
    {targetLabel && <p className="db-secondary">回填节点：{targetLabel}</p>}
    <Select label="本次生成账号" placeholder="自动分配，也可指定账号" className="db-generation-account" data={[{ value: DOUBAO_AUTO_ACCOUNT, label: '自动分配可用账号' }, ...(status?.accounts || []).map(item => ({ value: item.id, label: item.nickname || item.name, disabled: !item.enabled }))]} value={automatic || account ? accountId : null} onChange={value => doubaoState.select(projectId, value || DOUBAO_AUTO_ACCOUNT)} disabled={busy || !connected || !projectId} />
    {account && !accountReady && <p className="db-secondary">请打开所选账号窗口并完成登录确认，核对本机限制后再提交。</p>}
    <p className="db-secondary">当前请求通道：Seedance 2.0 Fast。实际可用参数仍以豆包页面核验结果为准。</p>
    <Textarea className="db-generation-prompt" label="视频提示词" placeholder="描述本次视频内容" minRows={6} maxRows={10} autosize value={prompt} onChange={event => setPrompt(event.currentTarget.value)} disabled={busy} />
    <Group className="db-generation-settings" grow><Select className="db-generation-duration" label="时长" value={duration} allowDeselect={false} data={DOUBAO_DURATIONS.map(value => ({ value: String(value), label: `${value} 秒` }))} disabled={busy} onChange={value => { if (value) setDuration(value) }} /><Select className="db-generation-ratio" label="画幅" value={ratio} allowDeselect={false} data={[...DOUBAO_RATIOS]} disabled={busy} onChange={value => { if (value) setRatio(value) }} /></Group>
    <Group justify="space-between"><strong>可选参考图（{activeReferences.length}/10）</strong><Button size="compact-xs" variant="subtle" disabled={busy} onClick={() => {setReferences(selectedReferences());setExcluded(new Set())}}>读取画布选中图片</Button></Group>
    <p className="db-secondary">没生成的资产不阻塞提交，参考图可以不选。提交时会按勾选后的顺序，把每张图的编号、资产身份和用途写入提示词；调换顺序会同步重编号。</p>
    {references.length ? references.map((reference, index) => <Group key={`${reference.url}-${index}`} justify="space-between"><Checkbox aria-label={`使用参考图：${reference.name}`} checked={!excluded.has(reference.url)} onChange={event=>{const checked=event.currentTarget.checked;setExcluded(prev=>{const next=new Set(prev);if(checked)next.delete(reference.url);else next.add(reference.url);return next;})}} label={`${excluded.has(reference.url)?'不使用':'参考图'+(activeReferences.findIndex(r=>r.url===reference.url)+1)} · ${reference.name}`} disabled={busy}/><Group gap={4}><Button size="compact-xs" variant="subtle" disabled={index === 0 || busy} onClick={() => move(index, -1)}>上移</Button><Button size="compact-xs" variant="subtle" disabled={index === references.length - 1 || busy} onClick={() => move(index, 1)}>下移</Button></Group></Group>) : <p className="db-secondary">本次没有参考图片，将按文字生成；也可以从画布选用已生成或已上传的图片。</p>}
    <Button className="db-generation-submit" loading={busy} disabled={submitted || !connected || !accountReady || !projectId || !prompt.trim() || !['5', '10', '15'].includes(duration) || !DOUBAO_RATIOS.some(value => value === ratio) || activeReferences.length > 10} onClick={() => {
      setMessage('')
      void (async () => {
        try {
          const receipt = await doubaoState.enqueue(async () => {
            const draft: DoubaoGenerationDraft = { prompt: prompt.trim(), duration: Number(duration), ratio, references:activeReferences, title: initialDraft?.title || '豆包视频' }
            validateDoubaoDraft(draft)
            const target = await prepareTarget(draft)
            if (!mounted.current || target.projectId !== projectId) throw new Error('当前画布已切换，本次未提交豆包')
            return { target, title: draft.title, text: draft.prompt, ...submissionAccount(accountId), model: DOUBAO_VIDEO_MODEL_NAME, duration: draft.duration, ratio, images: activeReferences }
          })
          onEnqueued?.(receipt.id, { prompt: prompt.trim(), duration: Number(duration), ratio, references:activeReferences, title: initialDraft?.title || '豆包视频' })
          if (mounted.current) {
            setSubmitted(true)
            setMessage(`已加入交接队列：${receipt.id.slice(0, 8)}，账号：${receipt.accountName || receipt.accountId}。平台是否接受提交，以原账号窗口和任务回执为准。`)
          }
        } catch { /* The shared state displays the actual submission failure. */ }
      })()
    }}>提交到豆包并回填画布</Button>
    <p className="db-secondary">点击后按当前账号分配方式提交生成。取消本机交接不等于撤回平台任务；未取得明确回执时不会自动重复提交。</p>
    {message && <p role="status">{message}</p>}
  </Stack>
}
