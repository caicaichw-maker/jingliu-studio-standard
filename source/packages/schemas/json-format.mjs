/** Local syntax repair only. Never invent values, close truncated documents, or call a model. */
export function readRecoverableJSON(raw) {
  if (raw.length > 4_000_000) throw new Error('JSON超过4 MB，请按集拆分')
  const changes = new Set()
  let text = raw
  if (text.startsWith('\uFEFF')) { text = text.slice(1); changes.add('BOM') }
  text = text.trim()
  const lines = text.split(/\r?\n/)
  if (/^```(?:json)?\s*$/i.test(lines[0] ?? '') && lines.at(-1)?.trim() === '```') {
    text = lines.slice(1, -1).join('\n').trim(); changes.add('JSON代码块外壳')
  }
  let cursor = 0
  let nodes = 0
  const space = () => { while (/\s/.test(text[cursor] ?? '') && cursor < text.length) cursor++ }
  const fail = (reason, position = cursor) => {
    const before = text.slice(0, position), line = before.split('\n').length
    const column = position - before.lastIndexOf('\n')
    throw new Error(`JSON第${line}行第${column}列：${reason}。原文保留，可编辑后继续；未重新调用模型`)
  }
  const nextNonSpace = (start) => {
    let pos = start
    while (pos < text.length && /\s/.test(text[pos])) pos++
    return pos
  }
  // In an object a comma ends a value only if followed by a real JSON key and colon.
  const objectKeyAhead = (start) => {
    let pos = nextNonSpace(start)
    if (text[pos] === '}') return true
    if (text[pos] !== '"') return false
    const from = pos++
    while (pos < text.length) {
      if (text[pos] === '\\') { pos += 2; continue }
      if (text[pos++] !== '"') continue
      try { JSON.parse(text.slice(from, pos)) } catch { return false }
      return text[nextNonSpace(pos)] === ':'
    }
    return false
  }
  const valueEndAhead = (start, parent) => {
    const pos = nextNonSpace(start), ch = text[pos]
    if (parent === 'root') return pos === text.length
    if (parent === 'object') return ch === '}' || ch === ',' && objectKeyAhead(pos + 1)
    return ch === ']' || ch === ',' && /["{\[\-0-9tfn\]]/.test(text[nextNonSpace(pos + 1)] ?? '')
  }
  const string = (key, parent) => {
    if (text[cursor++] !== '"') return fail('字符串需要双引号')
    let result = '"', literalQuotes = 0
    while (cursor < text.length) {
      const ch = text[cursor++]
      if (ch === '\\') {
        const escaped = text[cursor++]
        if (!escaped || !'"\\/bfnrtu'.includes(escaped)) return fail('反斜杠转义不完整或无法确定')
        result += '\\' + escaped
        if (escaped === 'u') {
          const hex = text.slice(cursor, cursor + 4)
          if (!/^[0-9a-f]{4}$/i.test(hex)) return fail('Unicode转义不完整')
          result += hex; cursor += 4
        }
      } else if (ch === '"') {
        if (key) {
          if (text[nextNonSpace(cursor)] !== ':') return fail('字段名边界不明确')
          return result + '"'
        }
        if (valueEndAhead(cursor, parent)) return result + '"'
        if (text[nextNonSpace(cursor)] === '"' && literalQuotes % 2 === 0) return fail('字符串之间缺少分隔，不能自动合并内容')
        result += '\\"'; literalQuotes++; changes.add('字符串引号转义')
      } else if (ch.charCodeAt(0) < 32) {
        result += JSON.stringify(ch).slice(1, -1); changes.add('字符串换行或控制字符转义')
      } else result += ch
    }
    return fail('字符串被截断')
  }
  const value = (parent, depth, path) => {
    if (depth > 100 || ++nodes > 100000) return fail('文档结构过深或过大')
    space()
    const ch = text[cursor]
    if (ch === '"') return string(false, parent)
    if (ch === '{' || ch === '[') {
      cursor++
      const object = ch === '{', end = object ? '}' : ']'
      const values = [], keys = new Map()
      space()
      if (text[cursor] === end) { cursor++; return ch + end }
      while (cursor < text.length) {
        space()
        const fieldPosition = cursor
        let prefix = '', field
        if (object) {
          if (text[cursor] !== '"') return fail('对象字段名需要双引号')
          const key = string(true, 'object'), decoded = JSON.parse(key)
          if (typeof decoded !== 'string') return fail('字段名无效')
          field = decoded
          space()
          if (text[cursor++] !== ':') return fail('字段缺少冒号')
          prefix = key + ':'
        }
        const childPath = [...path, object ? field : values.length]
        const encoded = value(object ? 'object' : 'array', depth + 1, childPath)
        if (object && keys.has(field)) {
          const previous = keys.get(field)
          const merged = mergeDuplicateValue(previous.encoded, encoded, childPath)
          if (merged === undefined) {
            return fail(`重复字段 ${JSON.stringify(childPath)} 的值冲突，请核对两份内容`, fieldPosition)
          }
          values[previous.index] = prefix + merged
          previous.encoded = merged
          changes.add('合并重复字段')
        } else {
          if (object) keys.set(field, { index: values.length, encoded })
          values.push(prefix + encoded)
        }
        space()
        if (text[cursor] === end) { cursor++; return ch + values.join(',') + end }
        if (text[cursor++] !== ',') return fail('字段或数组项之间缺少逗号，或正文被截断')
        space()
        if (text[cursor] === end) {
          cursor++; changes.add('末尾多余逗号'); return ch + values.join(',') + end
        }
      }
      return fail('对象或数组被截断')
    }
    const start = cursor
    while (cursor < text.length && !/[\s,}\]]/.test(text[cursor])) cursor++
    const token = text.slice(start, cursor)
    if (!/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)$/.test(token)) return fail('值不完整或不属于JSON类型')
    return token
  }
  const repaired = value('root', 0, [])
  space()
  if (cursor !== text.length) return fail('存在多个文档或额外内容，不能自动选择')
  return { value: JSON.parse(repaired), normalized: changes.size ? repaired : text, changes: [...changes] }
}

// Compare serialized numbers directly so distinct large integers never collapse through rounding.
function mergeDuplicateValue(first, second, path) {
  if (first === second) return first
  if (!first.startsWith('"') || !second.startsWith('"')) return undefined
  const a = JSON.parse(first), b = JSON.parse(second)
  if (a === b) return first
  if (path.length === 3 && path[0] === 'assets' && Number.isInteger(path[1]) && path[2] === 'prompt') {
    const [header, full, encoded] = a.length < b.length ? [a, b, second] : [b, a, first]
    if (/^图片比例[：:] *[0-9]+:[0-9]+$/.test(header)
      && (full.startsWith(header + '\n') || full.startsWith(header + '\r\n'))
      && full.slice(header.length).trim()) return encoded
  }
  return undefined
}
