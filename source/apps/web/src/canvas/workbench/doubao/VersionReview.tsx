import { useRef, useState } from 'react'
import { Modal } from '@mantine/core'
import { readVersion, type VersionSnapshot } from './versionSnapshot'
import { restoreGeneration } from './restoreGeneration'
import './generationManager.css'

export type ResolveChannel = (config: VersionSnapshot) => (() => void) | null
type Version = { url: string; sourceIndex: number; thumbnailUrl?: string | null }
export function VersionReview({ nodeId, rows, data, primary, promote, close, resolve, blocked }: {
  nodeId: string; rows: Version[]; data: Record<string, unknown>; primary: number; blocked: boolean
  promote: (row: Version) => void; close: () => void; resolve?: ResolveChannel
}) {
  const [left, setLeft] = useState(primary)
  const [right, setRight] = useState(primary === 0 ? 1 : 0)
  const [confirm, setConfirm] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const players = useRef<Array<HTMLVideoElement | null>>([])
  const pause = () => players.current.forEach(p => p?.pause())
  const play = async () => {
    setMessage('')
    try {
      await Promise.all(players.current.map(p => {
        if (!p) return
        p.currentTime = 0
        return p.play()
      }))
    } catch { pause(); setMessage('有视频无法播放，请检查原文件。') }
  }
  const restore = async (config: VersionSnapshot, index: number) => {
    const channel = resolve?.(config)
    if (!channel || saving || blocked) return
    setSaving(true)
    try {
      await restoreGeneration(nodeId, config)
      channel()
      setMessage('已恢复 V' + (index+1) + ' 的配置，未发起生成。')
    } catch (e: unknown) { setMessage(e instanceof Error ? e.message : '恢复失败') }
    finally { setSaving(false); setConfirm(null) }
  }
  const pair = rows.length > 1
  return <Modal opened centered size={pair ? 'min(1020px, 95vw)' : 'min(580px, 95vw)'} title={pair ? '版本对比' : '版本详情'}
    closeOnClickOutside={false} withCloseButton={!saving} closeOnEscape={!saving} onClose={() => { if(!saving){pause(); close()} }}>
    <div className="jl-generation">
      <div className="jl-g-row">
        <div><button onClick={() => void play()}>{pair ? '同步从头播放' : '从头播放'}</button> <button onClick={pause}>暂停</button></div>
        <span>{blocked ? '已锁定、只读或生成中，仅可查看' : '切换主版会更新导出与剪辑入口'}</span>
      </div>
      <div className="jl-g-compare">
        {(pair ? [left,right] : [left]).map((index, side) => {
          const row = rows[index]
          if (!row) return null
          const item: unknown = Array.isArray(data.videoResults) ? data.videoResults[row.sourceIndex] : null
          const config = readVersion(item && typeof item === 'object' && 'generationConfig' in item ? item.generationConfig : null)
          return <section key={side}>
            <div className="jl-g-row">
              <select aria-label={side ? '右侧版本' : '左侧版本'} disabled={saving} value={index} onChange={e => {
                pause(); setConfirm(null); setMessage('')
                const n = Number(e.target.value)
                if (n === (side ? left : right)) (side ? setLeft : setRight)(index)
                if (side) setRight(n)
                else setLeft(n)
              }}>
                {rows.map((_,i) => <option value={i} key={i}>V{i+1}{i === primary ? ' · 主版' : ''}</option>)}
              </select>
              {primary !== index && <button disabled={blocked || saving} onClick={() => { promote(row); setConfirm(null) }}>设为主版</button>}
            </div>
            <video key={row.url} controls ref={el => { players.current[side] = el }} poster={row.thumbnailUrl ?? undefined}
              muted={side > 0} preload="metadata" src={row.url} playsInline />
            {config ? <>
              <strong>{config.modelName} · {config.mode === 'api' ? 'API' : config.mode === 'chat' ? '聊天' : '画布'}</strong>
              <small>{config.ratio}　{config.duration} 秒　{config.resolution === 'auto' ? '自动分辨率' : config.resolution}　{new Date(config.createdAt).toLocaleString()}</small>
              <div className="jl-g-ref">{config.images.map((image,i) => <img key={i} src={image.url} alt={image.name} title={image.name} />)}</div>
              {config.videos.map((video,i) => <small key={i}>参考视频 {i+1} · {video.name}</small>)}
              <details><summary>查看生成提示词</summary><pre>{config.submitted || config.prompt}</pre></details>
              {!resolve?.(config) ? <small>原通道不可用，仅可查看。</small> : confirm === index ? <>
                <p>将替换当前分镜的提示词、参考图和生成参数，并切换生成通道。主版与成片保留。</p>
                <button disabled={saving} onClick={() => setConfirm(null)}>取消</button>{' '}
                <button className="jl-g-primary" disabled={blocked || saving} onClick={() => void restore(config,index)}>确认恢复 V{index+1}</button>
              </> : <button disabled={blocked || saving} onClick={() => { setConfirm(index); setMessage('') }}>恢复生成配置</button>}
            </> : <p>此版本没有保存生成配置。</p>}
          </section>
        })}
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  </Modal>
}
