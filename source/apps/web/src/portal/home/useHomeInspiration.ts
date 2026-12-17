import React from 'react'
import { listPromptLibrary } from '../../api/promptLibrary'
import { fetchPromptSamples, listLlmNodePresets } from '../../api/server'
import { STYLE_REFERENCE_BASE_LIMIT, STYLE_REFERENCE_USER_LIMIT } from '../../ui/styleReferenceFacets'

export type InspirationKind = 'prompt' | 'style'
export type HomeInspirationItem = {
  id: string; title: string; prompt: string; description: string; source: string; href?: string
  personalPresetId?: string
  basePresetId?: string
  media?: { kind: 'image' | 'video'; url: string; thumbnail: string }
}
type Feed = { items: HomeInspirationItem[]; loading: boolean; error: string }
const emptyFeed = (): Feed => ({ items: [], loading: true, error: '' })
const message = (error: unknown): string => error instanceof Error ? error.message : String(error)

async function prompts(): Promise<Feed> {
  const [library, samples] = await Promise.allSettled([listPromptLibrary({ page: 1, sort: 'time_desc' }), fetchPromptSamples({ source: 'all' })])
  const items: HomeInspirationItem[] = []
  const errors: string[] = []
  if (library.status === 'fulfilled') for (const entry of library.value.items) {
    const media = [...entry.media].sort((a, b) => a.order - b.order)[0]
    items.push({ id: `library:${entry.id}`, title: entry.title, prompt: entry.promptText, description: entry.description || '', source: entry.authorLabel || '提示词库', href: `/prompts/${encodeURIComponent(entry.id)}`,
      ...(media ? { media: { kind: media.kind, url: media.url, thumbnail: media.thumbnailUrl || '' } } : {}) })
  } else errors.push(`提示词库：${message(library.reason)}`)
  if (samples.status === 'fulfilled') for (const entry of samples.value.samples) {
    items.push({ id: `sample:${entry.id}`, title: entry.title, prompt: entry.prompt, description: entry.description || '', source: entry.source === 'custom' ? '我的提示词' : '提示词样本' })
  } else errors.push(`提示词样本：${message(samples.reason)}`)
  return { items, loading: false, error: errors.join('；') }
}

async function styles(): Promise<Feed> {
  const results = await Promise.allSettled([
    listLlmNodePresets({ type: 'image', scope: 'user', limit: STYLE_REFERENCE_USER_LIMIT }),
    listLlmNodePresets({ type: 'image', scope: 'base', limit: STYLE_REFERENCE_BASE_LIMIT }),
  ])
  const items: HomeInspirationItem[] = [], errors: string[] = []
  results.forEach((result, index) => {
    if (result.status === 'rejected') { errors.push(`${index === 0 ? '我的风格' : '风格预设'}：${message(result.reason)}`); return }
    for (const entry of result.value.filter(item => item.enabled !== false)) items.push({
      id: `style:${entry.scope}:${entry.id}`, title: entry.title, prompt: entry.prompt, description: entry.description || '', source: entry.scope === 'user' ? '我的风格' : '风格预设',
      ...(entry.scope === 'user' ? { personalPresetId: entry.id } : {}),
      ...(entry.scope === 'base' ? { basePresetId: entry.id } : {}),
      ...(entry.referenceImageUrl ? { media: { kind: 'image', url: entry.referenceImageUrl, thumbnail: '' } } : {}),
    })
  })
  return { items, loading: false, error: errors.join('；') }
}

export function useHomeInspiration(kind: InspirationKind, scope: string | null) {
  const [feeds, setFeeds] = React.useState<Record<InspirationKind, Feed>>({ prompt: emptyFeed(), style: emptyFeed() })
  const [nonce, setNonce] = React.useState(0)
  React.useEffect(() => {
    let active = true
    setFeeds(current => ({ ...current, [kind]: { ...current[kind], loading: true, error: '' } }))
    void (kind === 'prompt' ? prompts() : styles()).then(feed => { if (active) setFeeds(current => ({ ...current, [kind]: feed })) })
      .catch((error: unknown) => { if (active) setFeeds(current => ({ ...current, [kind]: { items: [], loading: false, error: message(error) } })) })
    return () => { active = false }
  }, [kind, scope, nonce])
  return { ...feeds[kind], reload: () => setNonce(current => current + 1) }
}
