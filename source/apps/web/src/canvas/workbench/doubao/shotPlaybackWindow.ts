import { trackShotPopup } from './shotPlaybackPriority'
import { toast } from '../../../ui/toast'

let player: Window | null = null

export function openShotPlayback(url: string, label: string, poster?: string) {
  const present = window.mingDesktop?.presentShotPlayback
  if (!present) return
  const popup = player && !player.closed ? player : window.open('about:blank', 'ming-jingliu-shot-player', 'popup')
  if (!popup) {
    toast('分镜播放窗未能打开，请重开桌面客户端后再试。', 'error')
    return
  }
  if (player !== popup) trackShotPopup(popup)
  player = popup
  const doc = popup.document
  doc.title = `分镜播放 · ${label}`
  doc.documentElement.lang = 'zh-CN'
  doc.documentElement.style.cssText = 'background:#000;color:#fff;color-scheme:dark'
  doc.body.style.cssText = 'position:relative;margin:0;width:100vw;height:100vh;overflow:hidden;font:14px system-ui,sans-serif'
  const previous = doc.querySelector('video')
  if (previous) {
    previous.pause()
    previous.removeAttribute('src')
    previous.load()
  }
  const video = doc.createElement('video')
  video.controls = true
  video.playsInline = true
  video.autoplay = true
  video.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain'
  video.setAttribute('aria-label', label)
  if (poster) video.poster = new URL(poster, window.location.href).href
  const status = doc.createElement('div')
  status.setAttribute('role', 'status')
  status.style.cssText = 'position:absolute;inset:0;display:grid;place-content:center;text-align:center;pointer-events:none'
  status.textContent = '正在读取视频…'
  doc.body.replaceChildren(video, status)
  doc.onkeydown = event => {
    if (event.key === 'Escape' && !doc.fullscreenElement) popup.close()
  }

  const showingCurrentVideo = () => !popup.closed && video.isConnected
  const showFallback = () => { if (showingCurrentVideo()) present({width:640, height:360}) }
  const wait = window.setTimeout(showFallback, 1200)
  const stopWaiting = () => window.clearTimeout(wait)
  popup.addEventListener('pagehide', stopWaiting, {once:true})
  video.addEventListener('loadedmetadata', () => {
    if (!showingCurrentVideo() || !video.videoWidth || !video.videoHeight) return
    stopWaiting()
    status.remove()
    present({width:video.videoWidth, height:video.videoHeight})
  })
  video.addEventListener('error', () => {
    if (!showingCurrentVideo()) return
    stopWaiting()
    video.controls = false
    status.textContent = '视频无法播放。按 Esc 关闭，或回到分镜重试。'
    doc.body.appendChild(status)
    if (!video.videoWidth) showFallback()
  })
  video.src = new URL(url, window.location.href).href
  popup.focus()
}
