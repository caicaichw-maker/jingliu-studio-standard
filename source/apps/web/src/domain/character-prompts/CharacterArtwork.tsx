import React from 'react'
import type { ArtworkView, ReferenceArtwork } from './referenceArtwork'

export function CharacterArtwork({ artwork, view, alt, expanded = false }: {
  artwork: ReferenceArtwork
  view: ArtworkView
  alt: string
  expanded?: boolean
}): JSX.Element {
  const [failed, setFailed] = React.useState(false)
  const [x, y, width, height] = artwork.regions[view]
  const style = { aspectRatio: `${width} / ${height}` }
  return (
    <span className="character-artwork" style={style}>
      {failed ? <span className="character-artwork__unavailable">图片加载失败</span> : (
        <img className="character-artwork__image" src={artwork.url} alt={alt} width={artwork.width} height={artwork.height}
          loading={expanded ? 'eager' : 'lazy'} decoding="async" draggable={false} onError={() => setFailed(true)}
          style={{ width: `${artwork.width / width * 100}%`, left: `${-x / width * 100}%`, top: `${-y / height * 100}%` }} />
      )}
    </span>
  )
}
