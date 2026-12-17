// The enlarged player lives in a separate document. Its playback also competes
// with the main window for the compositor, even when the overview is hidden.
const popupListeners = new Set<() => void>()
let popupPlaying = false

function trackVideos(doc: Document, selector: string, changed: (playing: boolean) => void) {
  const active = new Set<HTMLVideoElement>()
  let playing = false
  const publish = () => {
    if (playing === (active.size > 0)) return
    playing = active.size > 0
    if (playing) removals.observe(doc, {childList: true, subtree: true})
    else removals.disconnect()
    changed(playing)
  }
  // Removing a playing tile or switching review clips may not dispatch pause.
  const removals = new MutationObserver(() => {
    for (const video of active) if (!video.isConnected || video.ownerDocument !== doc) active.delete(video)
    publish()
  })
  const events = ['play', 'playing', 'pause', 'ended', 'error', 'emptied']
  const handle = (event: Event) => {
    const video = event.target as HTMLVideoElement | null
    if (video?.localName !== 'video') return
    if (event.type === 'play' || event.type === 'playing') {
      if (!video.matches(selector)) return
      active.add(video)
    } else active.delete(video)
    publish()
  }
  for (const type of events) doc.addEventListener(type, handle, true)
  doc.querySelectorAll<HTMLVideoElement>(selector).forEach(video => {
    if (!video.paused && !video.ended && !video.error) active.add(video)
  })
  publish()
  return () => {
    for (const type of events) doc.removeEventListener(type, handle, true)
    removals.disconnect()
    active.clear()
    publish()
  }
}

export type ShotPlaybackState = {
  playing: boolean
  popupPlaying: boolean
}

export function watchShotPlaybackDetail(doc: Document, changed: (state: ShotPlaybackState) => void) {
  let local = false
  let lastPlaying: boolean | null = null
  let lastPopup: boolean | null = null
  const sync = () => {
    const playing = local || popupPlaying
    if (playing === lastPlaying && popupPlaying === lastPopup) return
    lastPlaying = playing
    lastPopup = popupPlaying
    changed({ playing, popupPlaying })
  }
  const dispose = trackVideos(doc, '.dw-cut-workbench video, .jls-review-shell video', playing => {
    local = playing
    sync()
  })
  popupListeners.add(sync)
  sync()
  return () => {
    popupListeners.delete(sync)
    dispose()
  }
}

export function watchShotPlayback(doc: Document, changed: (playing: boolean) => void) {
  let last: boolean | null = null
  return watchShotPlaybackDetail(doc, ({ playing }) => {
    if (playing === last) return
    last = playing
    changed(playing)
  })
}

export function trackShotPopup(popup: Window) {
  const dispose = trackVideos(popup.document, 'video', playing => {
    popupPlaying = playing
    popupListeners.forEach(sync => sync())
  })
  popup.addEventListener('pagehide', dispose, {once:true})
}
