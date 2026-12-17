import { characterParts, type CharacterFeatures, type CharacterPart } from './catalog'

export const featureParts = Object.keys(characterParts) as CharacterPart[]
const heading = '【人物特征】'
const label = (part: CharacterPart) => `${characterParts[part]}（本项以此为准）：`

export function readCharacterFeatures(prompt: string): { original: string; features: CharacterFeatures } {
  const empty = { face: '', hair: '', outfit: '' }
  const lines = prompt.split('\n')
  const start = lines.map(line => line.trimEnd()).lastIndexOf(heading)
  if (start < 0) return { original: prompt, features: empty }

  const features = { ...empty }
  let end = start + 1
  for (; end < lines.length; end++) {
    const part = featureParts.find(key => lines[end].startsWith(label(key)))
    if (!part || features[part]) break
    features[part] = lines[end].slice(label(part).length).trim()
  }
  if (end === start + 1) return { original: prompt, features: empty }
  const original = [...lines.slice(0, start), ...lines.slice(end)].join('\n').trimEnd()
  return { original, features }
}

export function writeCharacterFeatures(prompt: string, features: CharacterFeatures): string {
  const { original } = readCharacterFeatures(prompt)
  const lines = featureParts.flatMap(part => {
    const value = features[part].split(/\r?\n/).map(line => line.trim()).filter(Boolean).join(' ')
    return value ? [`${label(part)}${value}`] : []
  })
  return lines.length ? [original.trimEnd(), [heading, ...lines].join('\n')].filter(Boolean).join('\n\n') : original
}
