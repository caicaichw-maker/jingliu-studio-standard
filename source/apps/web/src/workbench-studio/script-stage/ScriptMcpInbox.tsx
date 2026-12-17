import React from 'react'

type Grant = { id: string; url: string; token: string; expires: number }
type Diagnosis = { index: number; prompt: string; duration: number; context: string; frames: string[] }
type Inbox = {
  open(shotCount?: number, diagnosis?: Diagnosis): Promise<Grant>
  review(id: string, action: 'peek' | 'close' | 'accept'): Promise<{ text: string | null } | null>
}

export type PromptRow = { index: number; prompt: string }
type Props = {
  diagnosis?: Diagnosis
  shots?: readonly { id: string; label: string; prompt: string }[]
  onPrompts?: (rows: PromptRow[]) => void
  script: string
  busy: boolean
  onApply?: (text: string) => void
}

export function ScriptMcpInbox({ script, busy, onApply, shots, onPrompts, diagnosis }: Props) {
  const inbox = (window as Window & { jingliuScriptInbox?: Inbox }).jingliuScriptInbox
  const [base, setBase] = React.useState<string | null>(null)
  const [grant, setGrant] = React.useState<Grant | null>(null)
  const [draft, setDraft] = React.useState('')
  const [message, setMessage] = React.useState('')
  const dialog = React.useRef<HTMLDialogElement>(null)
  const version = React.useRef(0)
  const accepting = React.useRef(false)
  const [cancelled, setCancelled] = React.useState(false)
  const snapshot = React.useRef(shots)
  const [selected, select] = React.useState<number[]>([])
  const ready = snapshot.current === shots && !cancelled && base !== null && !busy && script === base

  React.useLayoutEffect(() => {
    if (base === null || !inbox) return
    dialog.current?.showModal()
    if (!ready) {
      setCancelled(true)
      setGrant(null)
      setDraft('')
      setMessage('工作台状态已变，收稿已取消。请关闭后重试。')
      return
    }
    const ticket = ++version.current
    let timer: number
    let connection: Grant | undefined
    const close = () => {
      if (connection) void inbox.review(connection.id, 'close').catch(() => undefined)
    }
    function fail() {
      if (ticket !== version.current) return
      version.current++
      close()
      setGrant(null)
      setDraft('')
      setMessage('连接不可用或已过期。请关闭后重新开启。')
    }
    void inbox.open(shots?.length, diagnosis).then((session) => {
      connection = session
      if (ticket !== version.current) return close()
      setGrant(session)
      const poll = async () => {
        if (ticket !== version.current || accepting.current) return
        const result = await inbox.review(session.id, 'peek')
        if (ticket !== version.current || accepting.current) return
        if (!result) return fail()
        if (result.text) setDraft(result.text)
        timer = window.setTimeout(() => void poll().catch(fail), result.text ? 2000 : 700)
      }
      void poll().catch(fail)
    }).catch(fail)
    return () => {
      version.current++
      window.clearTimeout(timer)
      close()
    }
  }, [base, ready, inbox, shots, diagnosis])

  if (!inbox) return null
  const fix: { prompt: string; reason: string } | null = diagnosis && draft ? JSON.parse(draft) : null
  const rows: PromptRow[] = shots && draft ? JSON.parse(draft) : []
  function dismiss() {
    select([])
    dialog.current?.close()
    setBase(null)
    setCancelled(false)
    setDraft('')
    setGrant(null)
    setMessage('')
    accepting.current = false
  }
  async function accept() {
    if (!ready || !grant || !draft || !inbox || accepting.current) return
    accepting.current = true
    const ticket = version.current
    const result = await inbox.review(grant.id, 'accept').catch(() => null)
    if (version.current !== ticket) return
    if (result?.text !== draft || Date.now() >= grant.expires) {
      setMessage('来稿已失效，未写入。请关闭后重试。')
      setGrant(null)
      setDraft('')
      return
    }
    if (fix) onApply?.(fix.prompt)
    else if (shots) onPrompts?.(rows.filter(row => selected.includes(row.index)))
    else onApply?.(script ? script + '\n\n' + draft : draft)
    dismiss()
  }
  return <>
    <button type="button" className="jls-btn-ghost" data-compact="true" disabled={busy || (!!shots && !shots.length)}
      onClick={() => { snapshot.current = shots; setBase(script) }}>{diagnosis ? '授权本镜给 MCP' : shots ? 'MCP 分镜提示词' : 'MCP 收稿'}</button>
    {base !== null && <dialog ref={dialog} aria-label={diagnosis ? '分镜诊断' : shots ? 'MCP 分镜提示词' : 'MCP 剧本收稿'} onCancel={dismiss}
      style={{ width: 'min(540px, 86vw)', padding: 24, border: '1px solid #8886', borderRadius: 16,
        background: '#202026', color: '#fafafa', fontSize: 14, lineHeight: 1.6 }}>
      <strong style={{ fontSize: 18 }}>{draft ? '核对来稿' : diagnosis ? '第 ' + diagnosis.index + ' 镜诊断' : shots ? 'MCP 分镜提示词' : 'MCP 剧本收稿'}</strong>
      <p role="status">{message || (draft ? diagnosis ? '仅更新本镜提示词，保留视频，不自动重新生成。' : shots ? '仅替换勾选项的提示词。保留时长和引用，不生成视频。' : '仅写入本集剧本正文，保留原有资产和分镜。请核对内容后再拆分。'
        : grant ? '等待来稿 · 仅收一份 · ' + new Date(grant.expires).toLocaleTimeString() + ' 失效' : '正在开启本机接收…')}</p>
      {grant && !draft && <>
        <p>在同一台电脑的 MCP 客户端中配置 Streamable HTTP。密钥只填入请求头，请勿发到聊天中。</p>
        <label>服务地址<input readOnly style={{ width: '100%' }} value={grant.url} onFocus={e => e.target.select()} /></label>
        <details><summary>显示密钥（请勿分享屏幕）</summary><label>Authorization 请求头值<input type="text" autoComplete="off" readOnly style={{ width: '100%' }}
          value={'Bearer ' + grant.token} onFocus={e => e.target.select()} /></label></details>
        {diagnosis ? <p>请对助手说「调用 read_shot，分析第 {diagnosis.index} 镜{diagnosis.frames.length ? '的三张采样图和提示词' : '的提示词'}，解释问题，调用 propose_shot_fix 提交修改。」</p> : shots ? <p>仅提供本集镜数（{shots.length}），请按列表顺序从 1 编号。可对助手说「调用 propose_shot_prompts，把第 1 镜的提示词放入 shots，index 填 1，prompt 填正文。」</p> : <p>连好后可对助手说「写一段以反转结尾的短剧，调用 propose_script，将纯文本剧本放进 text 提交到镜流。」</p>}
      </>}
      {shots && draft && <div style={{ maxHeight: '48vh', overflow: 'auto' }}>
        {rows.map(({ index, prompt }) => {
          const shot = shots[index - 1]
          return <label key={shot.id} style={{ display: 'block', padding: 12, background: '#141418',
            marginBottom: 8, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            <input type="checkbox" checked={selected.includes(index)}
              onChange={e => select(e.target.checked ? [...selected, index] : selected.filter(i => i !== index))} />
            第 {index} 镜 · {shot.label}
            <div style={{ color: '#bbb' }}>原稿　{shot.prompt || '空'}</div>
            <div style={{ color: '#ffabd0' }}>来稿　{prompt}</div>
          </label>
        })}
      </div>}
      {!shots && draft && <pre dir="auto" style={{ maxHeight: '44vh', overflow: 'auto', whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere', padding: 14, background: '#141418', fontFamily: 'inherit' }}>{fix ? ['诊断', fix.reason, '', '原稿', script, '', '建议稿', fix.prompt].join('\n') : draft}</pre>}
      <div style={{ display: 'flex', justifyContent: 'end', gap: 12 }}>
        <button type="button" className="jls-btn-ghost" onClick={dismiss}>关闭并撤销连接</button>
        {draft && <button type="button" className="jls-btn-ghost" disabled={!ready || (!!shots && !selected.length)}
          style={{ background: '#ac2062', color: '#fff' }} onClick={() => void accept()}>
          {diagnosis ? '确认更新第 ' + diagnosis.index + ' 镜' : shots ? '替换已选 ' + selected.length + ' 镜' : script ? '追加到剧本末尾' : '填入剧本正文'}
        </button>}
      </div>
    </dialog>}
  </>
}
