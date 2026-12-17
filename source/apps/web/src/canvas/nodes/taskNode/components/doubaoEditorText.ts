import type { DoubaoReferenceCaption } from '../../../../ui/doubao/doubaoNodeDraft'
import type { ReferenceImageDescription } from '../referenceImageDescriptions'

// Editor-only aliases distinguish generated reference lines from ordinary @ mentions.
const captionTokenPattern = /@ming-caption-([^\s@~]+)~/gu
const captionLinePattern = /^@ming-caption-([^\s@~]+)~[ \t]*(.*)$/u

export const doubaoCaptionToken = (key: string): string =>
  'ming-caption-' + encodeURIComponent(key).replace(/~/g, '%7E') + '~'

export function formatDoubaoEditorText(body: string, captions: readonly DoubaoReferenceCaption[]): string {
  const lines = captions.flatMap(({ key, name, usage }) => {
    const text = [name.trim(), usage.trim() && '用途：' + usage.trim()].filter(Boolean).join('；')
    return text ? ['@' + doubaoCaptionToken(key) + ' ' + text.replace(/[\r\n]+/g, ' ')] : []
  })
  return lines.length ? [...lines, body].filter(Boolean).join('\n') : body
}

function decodeKey(encoded: string): string {
  try { return decodeURIComponent(encoded) }
  catch { return encoded }
}

export function splitDoubaoEditorText(text: string, mentionsByCaption: ReadonlyMap<string, string>) {
  const captions = new Map<string, string>()
  const body: string[] = []
  for (const line of text.split('\n')) {
    const caption = captionLinePattern.exec(line)
    const key = caption && decodeKey(caption[1])
    if (caption && key && !mentionsByCaption.has(key)) {
      body.push(caption[2])
    } else if (caption && key && !captions.has(key)) {
      // Chromium can leave a blank caret line immediately above an intact chip.
      while (body.at(-1) === '') body.pop()
      captions.set(key, caption[2])
    } else {
      body.push(line.replace(captionTokenPattern, (_, encoded: string) => {
        const mention = mentionsByCaption.get(decodeKey(encoded))
        return mention ? '@' + mention : ''
      }))
    }
  }
  return { body: body.join('\n'), captions }
}

export function doubaoCaptionDescription(text: string): ReferenceImageDescription {
  const updated = text.trim()
  const startOfUsage = '用途：'
  if (updated.startsWith(startOfUsage)) {
    return { name: '', usage: updated.slice(startOfUsage.length).trim(), inheritUsage: false }
  }
  const separator = '；' + startOfUsage
  const index = updated.indexOf(separator)
  return {
    name: index < 0 ? updated : updated.slice(0, index).trim(),
    usage: index < 0 ? '' : updated.slice(index + separator.length).trim(),
    inheritUsage: false,
  }
}
