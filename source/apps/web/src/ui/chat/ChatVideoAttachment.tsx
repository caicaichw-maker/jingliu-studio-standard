import React, { useState } from 'react'
import { IconPlayerPlay } from '@tabler/icons-react'
import { useUIStore } from '../uiStore'

export function ChatVideoAttachment({ url, title }: { url: string; title: string }): JSX.Element {
  const [duration, setDuration] = useState<number | null>(null)
  return <button type="button" className="chat-video-attachment" aria-label={`观看原片：${title}`} title={`观看原片：${title}`} onClick={() => useUIStore.getState().openPreview({ kind: 'video', url, name: title })}>
    <video src={url.split('#')[0] + '#t=0.1'} muted playsInline preload="metadata" aria-hidden="true"
      onLoadedMetadata={event => { const seconds = event.currentTarget.duration; if (Number.isFinite(seconds)) setDuration(seconds) }}/>
    <span className="chat-video-attachment-play" aria-hidden="true"><IconPlayerPlay size={17}/></span>
    {duration !== null && <small>{duration.toFixed(1)} 秒</small>}
  </button>
}
