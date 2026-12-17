type JsonString = { text: string; end: number; complete: boolean }

/** Decode only received JSON string characters; unfinished escapes remain hidden. */
function readString(raw: string, start: number): JsonString {
  let text = '', i = start + 1
  while (i < raw.length) {
    const char = raw[i++]
    if (char === '"') return { text, end: i, complete: true }
    if (char !== '\\') { text += char; continue }
    if (i >= raw.length) break
    const escape = raw[i++]
    if (escape === 'u') {
      const code = raw.slice(i, i + 4)
      if (code.length !== 4 || !/^[0-9a-fA-F]{4}$/.test(code)) break
      text += String.fromCharCode(parseInt(code, 16)); i += 4
    } else {
      const decoded: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }
      if (!(escape in decoded)) break
      text += decoded[escape]
    }
  }
  const last = text.charCodeAt(text.length - 1)
  if (last >= 0xd800 && last <= 0xdbff) text = text.slice(0, -1)
  return { text, end: raw.length, complete: false }
}

/** A read-only preview, never a repair or an accepted document. */
export function proCandidatePreview(raw: string, includePrompts = true): string {
  const parts: string[] = []
  let i = 0, label = ''
  while (i < raw.length) {
    if (raw[i] === '}') label = ''
    if (raw[i] !== '"') { i++; continue }
    const key = readString(raw, i); i = key.end
    if (!key.complete) break
    while (i < raw.length && /\s/.test(raw[i])) i++
    if (raw[i] !== ':') continue
    i++
    while (i < raw.length && /\s/.test(raw[i])) i++
    if (raw[i] !== '"') continue
    const value = readString(raw, i); i = value.end
    if (key.text === 'content') parts.push(value.text)
    if (key.text === 'name' || key.text === 'label') label = value.text
    if (includePrompts && key.text === 'prompt') parts.push(`${label ? `${label} · ` : ''}提示词\n${value.text}`)
    if (!value.complete) break
  }
  return parts.join('\n\n')
}
