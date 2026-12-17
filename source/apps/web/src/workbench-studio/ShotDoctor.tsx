import React from 'react'
import type { StudioShotRow } from './studioProjectData'
import { ScriptMcpInbox } from './script-stage/ScriptMcpInbox'

export async function sampleShot(url: string): Promise<string[]> {
  const video = document.createElement('video')
  video.crossOrigin = 'anonymous'
  video.muted = true
  video.preload = 'auto'
  function wait(event: string) {
    return new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => finish(false), 12000)
      const ok = () => finish(true)
      const fail = () => finish(false)
      function finish(success: boolean) {
        window.clearTimeout(timer)
        video.removeEventListener(event, ok)
        video.removeEventListener('error', fail)
        if (success) resolve()
        else reject(Error('无法解码当前版本，请改用文字诊断'))
      }
      video.addEventListener(event, ok)
      video.addEventListener('error', fail)
    })
  }
  try {
    const ready = wait('loadeddata')
    video.src = url
    await ready
    if (!Number.isFinite(video.duration) || !video.duration || !video.videoWidth) throw Error('无法读取视频时长')
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 768 / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const frames: string[] = []
    for (const ratio of [0.1, 0.5, 0.9]) {
      const seek = wait('seeked')
      video.currentTime = ratio * video.duration
      await seek
      if (Math.abs(video.currentTime - ratio * video.duration) > 0.1) throw Error('视频不支持准确定位，请改用文字诊断')
      const ctx = canvas.getContext('2d')
      if (!ctx) throw Error('无法读取画面')
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      frames.push(canvas.toDataURL('image/jpeg', 0.78).split(',')[1])
    }
    return frames
  } finally {
    video.removeAttribute('src')
    video.load()
  }
}

export function resolveShotRequest(shots: StudioShotRow[], request: string) {
  const normalized = request.normalize('NFKC')
  const numbers = normalized.match(/\d+/g)
  if (numbers?.length !== 1 || !/(?:第\s*\d+\s*(?:号)?(?:分镜|镜)|\d+\s*(?:号)?(?:分镜|镜)|分镜\s*#?\d+|#\d+)/.test(normalized)) return
  const matches = shots.filter(s => s.index === Number(numbers[0]))
  return matches.length === 1 ? matches[0] : undefined
}

export function diagnoseShot(shot: StudioShotRow, request: string) {
  const notes: string[] = []
  const rules: string[] = []
  if (/抖动|晃动|运镜|镜头乱/.test(request)) {
    notes.push('按反馈约束机位，避免多个运镜指令相互干扰。')
    rules.push('保持水平稳定的机位，平滑跟随主体，不突然变焦或跳切。')
  }
  if (/僵硬|表情|木讷/.test(request)) {
    notes.push('补充表演节奏，让情绪通过视线和呼吸呈现。')
    rules.push('目光先回应对方，短暂停顿后自然带动面部和肩颈，避免夸张表情。')
  }
  if (/穿帮|变脸|不一致|连续性/.test(request)) {
    notes.push('加强人物外观和空间连续性。')
    rules.push('保持参考人物的五官、发型与服装一致，遵守前镜的视线方向与道具位置。')
  }
  if (/固定机位|固定镜头/.test(shot.prompt) && /环绕|推镜|拉镜|跟拍/.test(shot.prompt)) {
    notes.push('原稿同时要求固定和移动镜头，请明确选择一种。')
  }
  if (shot.missingRefNames.length) notes.push('缺少参考图：' + shot.missingRefNames.join('、'))
  const extra = rules.filter(rule => !shot.prompt.includes(rule))
  return { reason: notes.join(' ') || '未检测到明确的文字冲突。请描述问题，例如表情僵硬、画面晃动或人物变脸。',
    prompt: extra.length ? [shot.prompt, '【表演与拍摄补充】', ...extra].join('\n') : '' }
}

type Props = {
  incoming?: { text: string; id: string; index: number } | null
  consumed?: () => void
  shots: StudioShotRow[]
  apply: (shot: StudioShotRow, prompt: string) => Promise<void>
}
export function ShotDoctor({ shots, apply, incoming, consumed }: Props) {
  const [request, setRequest] = React.useState('')
  const dialog = React.useRef<HTMLDialogElement>(null)
  const [open, setOpen] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [saveError, setSaveError] = React.useState('')
  const shot = resolveShotRequest(shots, request)
  async function commit(target: StudioShotRow, text: string) {
    setSaving(true)
    setSaveError('')
    try {
      await apply(target, text)
      dialog.current?.close()
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : '保存失败，请重试。')
    } finally {
      setSaving(false)
    }
  }
  React.useEffect(() => {
    if (!incoming) return
    const target = resolveShotRequest(shots, incoming.text)
    setRequest(target && target.id === incoming.id && target.index === incoming.index ? incoming.text : '')
    setOpen(true)
    if (!dialog.current?.open) dialog.current?.showModal()
    consumed?.()
  }, [incoming, shots, consumed])
  return <>
    <button type="button" className="jls-btn-ghost" disabled={!shots.length}
      onClick={() => { setOpen(true); dialog.current?.showModal() }}>水母诊断</button>
    <dialog ref={dialog} aria-label="水母分镜诊断" onCancel={e => { if (saving) e.preventDefault() }}
      onClose={() => { setOpen(false); setSaveError('') }}
      style={{ width: 'min(640px,86vw)', background: '#202026', color: '#fafafa', border: '1px solid #8886',
        borderRadius: 16, padding: 22, fontSize: 14, lineHeight: 1.6 }}>
      <button type="button" className="jls-btn-ghost" disabled={saving} style={{ float: 'right' }} onClick={() => dialog.current?.close()}>关闭</button>
      <strong>水母 · 单镜诊断</strong>
      <p>按本集原镜号定位。文字检查在本机完成，不会生成视频。</p>
      <input className="jls-input" style={{ width: '100%' }} aria-label="分镜诊断要求" placeholder="比如第12分镜表情僵硬，帮我优化"
        disabled={saving} value={request} onChange={e => { setSaveError(''); setRequest(e.target.value) }} />
      {saveError && <p role="alert">{saveError}</p>}
      {saving && <p role="status">正在保存本镜提示词…</p>}
      {open && !saving && (shot ? <Review key={JSON.stringify([shot.id,shot.index,shot.videoUrl,shot.prompt,shot.status])}
        shot={shot} shots={shots} request={request} apply={commit} />
        : <p>请输入一个有效镜号，例如「第12镜」。</p>)}
    </dialog>
  </>
}

function Review({ shot, shots, request, apply }: Props & { shot: StudioShotRow; request: string }) {
  const [context, include] = React.useState(false)
  const [frames, setFrames] = React.useState<string[]>([])
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const local = diagnoseShot(shot, request)
  const adjacent = context ? shots.filter(s => Math.abs(s.index - shot.index) === 1)
    .map(s => '第' + s.index + '镜 ' + s.prompt).join('\n') : ''
  const diagnosis = React.useMemo(() => ({
    index: shot.index, duration: shot.duration, prompt: shot.prompt, context: adjacent, frames,
  }), [shot.index, shot.duration, shot.prompt, adjacent, frames])
  async function run(task: () => Promise<void>) {
    setError('')
    setBusy(true)
    try { await task() } catch (e) { setError(e instanceof Error ? e.message : '操作失败') }
    finally { setBusy(false) }
  }
  function update(prompt: string) {
    void apply(shot, prompt)
  }
  if (shot.status === 'running' || !shot.prompt.trim()) return <p>请等待生成结束并确认本镜已有提示词。</p>
  return <>
    <h3>第 {shot.index} 镜 · {shot.title} · {shot.duration} 秒</h3>
    <div style={{ whiteSpace: 'pre-wrap', maxHeight: 145, overflow: 'auto' }}>{shot.prompt}</div>
    <p>本地文字检查　{local.reason}</p>
    {local.prompt && <details><summary>预览本地建议稿</summary>
      <p style={{ whiteSpace: 'pre-wrap' }}>{local.prompt}</p>
      <button type="button" className="jls-btn-primary" disabled={busy} onClick={() => update(local.prompt)}>确认更新本镜提示词</button>
    </details>}
    <hr />
    <strong>外部 MCP 诊断</strong>
    <p>授权后客户端可读取本镜提示词、镜号和时长，可能转发给模型。采样图仅代表当前选版的三个时刻，无法判断完整动作或声音。</p>
    <label><input type="checkbox" checked={context} onChange={e => include(e.target.checked)} />附带相邻镜提示词</label>
    {adjacent && <details><summary>查看相邻镜内容</summary>{adjacent}</details>}
    <div>{shot.videoUrl && <button className="jls-btn-ghost" type="button" disabled={busy}
      onClick={() => frames.length ? setFrames([]) : void run(async () => setFrames(await sampleShot(shot.videoUrl!)))}>
      {frames.length ? '移除采样图' : '预览并附上当前视频三帧'}</button>}
      {frames.map((frame,i) => <img key={i} alt={['10%', '50%', '90%'][i]} style={{ width:'31%', maxHeight:160, objectFit:'contain' }}
        src={'data:image/jpeg;base64,' + frame} />)}</div>
    <ScriptMcpInbox diagnosis={diagnosis} busy={busy} script={shot.prompt} onApply={update} />
    <p role="status">{busy ? '处理中…' : error}</p>
  </>
}
