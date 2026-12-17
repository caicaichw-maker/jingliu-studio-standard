import type { Node } from '@xyflow/react'
import { pickPrimaryImageFromNode } from '../../canvas/nodes/taskNode/upstreamReferences'
import {readReferenceImageDescriptions} from '../../canvas/nodes/taskNode/referenceImageDescriptions'

const text = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

export function doubaoReferenceNameForNode(node: Node): string {
  const role=text(node.data.replicaAssetRole),subject=text(node.data.replicaAssetSubject),usage=text(node.data.replicaReferenceDescription)
  const roles:Record<string,string>={character:'人物',pet:'宠物',scene:'场景',prop:'道具',information:'事实资料'}
  if(role&&subject&&usage)return `${roles[role]||role}：${subject}；用途：${usage}`
  const title = text(node.data.label) || text(node.data.assetName)
  const identity = text(node.data.assetLabel)
  const name = title && identity && title !== identity ? `${title}；${identity}` : title || identity
  const state = text(node.data.stateVersion)
  return state ? `${name}；用途：${state}` : name
}

function sourceUrls(node: Node): string[] {
  const results: unknown[] = Array.isArray(node.data.imageResults) ? node.data.imageResults : []
  return [...new Set([pickPrimaryImageFromNode(node), text(node.data.imageUrl), ...results.map(result =>
    result && typeof result === 'object' && 'url' in result ? text(result.url) : '',
  )].filter(Boolean))]
}

/** Resolve by actual asset URL and explicit canvas links, never by guessing image content. */
export function resolveDoubaoReferenceNames(nodes: Node[], preferred: Node[],descriptionValue?:unknown): Map<string, string> {
  const descriptions=readReferenceImageDescriptions(descriptionValue)
  const identities = (sources: Node[]): Map<string, Set<string>> => {
    const result = new Map<string, Set<string>>()
    for (const source of sources) {
      const description=descriptions[source.id],alias=description?.name.trim(),usage=description?.usage.trim()||text(source.data.stateVersion)
      const name = alias||usage
        ? [alias||text(source.data.replicaAssetSubject)||text(source.data.label)||text(source.data.assetLabel)||'参考图',usage?`用途：${usage}`:''].filter(Boolean).join('；')
        : doubaoReferenceNameForNode(source)
      if (!name) continue
      for (const url of sourceUrls(source)) {
        const names = result.get(url) || new Set<string>()
        names.add(name); result.set(url, names)
      }
    }
    return result
  }
  const result = new Map<string, string>()
  const images = nodes.filter(node => ['image', 'imageEdit', 'storyboard', 'storyboardImage'].includes(String(node.data.kind)))
  for (const [url, names] of identities(images)) if (names.size === 1) result.set(url, [...names][0])
  for (const [url, names] of identities(preferred)) result.set(url, [...names].join('；'))
  return result
}
