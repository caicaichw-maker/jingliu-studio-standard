export type DialogueEntryKind = 'dialogue' | 'narration' | 'monologue'

export type ExtractedDialogueEntry = {
  kind: DialogueEntryKind
  speaker: string
  text: string
  rawQuoted?: string
  rawQuoteStart?: number
  rawQuoteEnd?: number
  openQuote?: string
  closeQuote?: string
}

export type DialogueSpeechStats = {
  spokenChars: number
  estimatedSec: number
  overtime: boolean
}

type DeclaredSpeaker = {
  name: string
  kind: DialogueEntryKind
  aliases: string[]
}

type TextRange = {
  start: number
  end: number
}

export const EMPTY_DIALOGUE_PLACEHOLDER = '（无独立台词摘要）'
export const DEFAULT_SPEECH_CHARS_PER_SEC = 4.5

const NON_SPEECH_CUE_RE =
  /(?:参照|参考|资产|采用|延续|角色名|场景名|道具名|命名为|标签|画面文字|花字|标题|LOGO|logo|包装|包装正面|包装背面|正面印|背面印|印着|印有|仅印|印黑色|印简洁黑字|印刷|清晰呈现|呈现|写着|写下|招牌|牌匾|横幅|字幕条|字幕显示|花字显示|贴纸|板书|跳出数字|跳出文字|显示数字|显示文字|屏幕显示|液晶屏显示|浮现文字|浮现字样|配料表|原料组成|保证值|棒尖沿|轻点|强化|完整念完|念完|插画与|下半区|白色区|圆角框内|→)\s*[：:]?\s*$/i

const SILENT_TEXT_RE = /^(?:无|暂无|无台词|无对白|无旁白|无独白|纯画面|纯音效|仅音效|none|null|-|—)$/i

const ONOMATOPOEIA_RE =
  /^(?:砰|咚|啪|咔嚓|咔嗒|哗啦|哗啦啦|咣当|轰隆|叮当|嘶啦|嗡|铛|嘭|哐当|咔|嘎嘣脆|咔嚓！嘎嘣脆)[！!。~…\s]*$/u

const NARRATION_SPEAKER_RE = /^(?:画外旁白女声|画外旁白男声|画外旁白|旁白|画外音|解说|说书人|配音|口播|播报|vo)$/i
const MONOLOGUE_SPEAKER_RE = /^(?:独白|内心独白|心声|内心|内心os|os)$/i

const SPEECH_SECTION_HEADER_RE =
  /【(台词|对白|旁白|独白|内心独白|画外音|口播|配音|角色台词|人物台词|台词与旁白|台词\/旁白|台词与独白)[^】\n]{0,10}】/g

const NON_SPEECH_SECTION_NAME_RE =
  /^(?:参考职责|主体与参考|全局光影画风|场景与画幅|产品外观正向锁定|注意事项|声音与画面约束|收束与约束|连续性)$/

const VOICE_SECTION_NAME_RE = /^(?:角色声音|人物音色|固定声线)$/

const SPEECH_VERB_TAIL_RE =
  /(?:说出|喊出|喝出|叫出|问出|吐出|念出|读出|报出|道出|抛出|脱口而出|放狠话道|脱口喊道|大声喊道|高声喊道|沉声喝止|厉声喝止|冷声喝止|喝止|制止|打断|反驳|驳斥|吐槽|宣称|宣告|宣布|喊话|放话|抛钩|抛句|提醒|警告|叮嘱|嘱咐|劝说|安慰|鼓励|询问|提问|回答|回应|解释|介绍|科普|推荐|安利|种草|呼吁|反问|追问|说道|喊道|吼道|喝道|叱道|叫道|骂道|哭道|哽咽道|喃喃道|低喃|问道|答道|笑道|大笑道|冷笑道|叹道|赞道|赞叹道|夸赞道|惊叹道|感叹道|惊呼道|质疑道|质问道|解释道|介绍道|打趣道|嘀咕道|嘀咕|嘟囔|自语|婉拒道|嘲讽道|调侃道|抱怨道|安慰道|叮嘱道|嘱咐道|催促道|嚷道|斥道|怒斥道|低语道|嘶吼道|回应道|追问道|反问道|补充道|接话道|插话道|开口说|开口道|开口|出声|发声|高呼|大喝|厉喝|暴喝|低喝|断喝|喝问|怒问|笑问|大声说|低声说|沉声说|朗声说|轻声说|接着说|同步说|汇报|怒斥|质问|大喊|高喊|惊呼|赞叹|口播|配音|播报|朗诵|脱口|(?<![所据听传解不没别无休少])(?:说|喊|吼|问|答|念))(?:完整台词|完整对白|开场台词|开场白|金句|台词|对白|前半句|后半句|中段|尾句|首句|原话|独白|旁白|心声|口播)?\s*[：:,，]?\s*$/u

const LISTENER_CLAUSE_RE =
  /(?:面向|朝向|对着|望向|看向|盯着|转向|瞪向|指向|指着|凑到|送到|递向|交给|询问|递给|递到|拍拍|拉住|扶着|举到|扫视|看着|迎上|答复|与|和|跟|朝|对)[^，,。；;、\n]{0,16}/gu

const NON_SPEAKER_LABEL_RE =
  /^(?:画面|镜头|景别|运镜|光影|画风|参考|场景|背景|前景|中景|近景|特写|全景|时间|风格|音效|音乐|字幕|比例|时长|提示词|正面|背面|文字|印刷|内容|标题|花字|配料表|原料组成|产品|包装|动作|声音|音频|构图|光线|注意|收束|角色声音|人物音色|固定声线|台词|对白|普通话|语气|画外)$/u

const VISUAL_COLON_LABEL_RE =
  /(?:^|[，,。；;\n\s\]】])(?:画面|景别|运镜|光影|画风|参考|场景|背景|前景|音效|音乐|配乐|字幕|花字|标题|包装|文字|印刷|配料表|原料组成|标识|Logo|LOGO|提示词|注意|约束|收束)\s*[：:]\s*$/i

function classifySpeaker(rawSpeaker: string): { kind: DialogueEntryKind; speaker: string } {
  const cleaned = rawSpeaker
    .replace(/[（(][^）)\n]{0,24}[）)]/g, '')
    .replace(
      /(?:开口说出|开口说|开口道|开口|同步说|同步|激动地|低声说|低声|大声说|大声|沉声说|沉声|冷笑着|冷笑|冷哼|笑着|笑道|大笑道|说道|喊道|吼道|喝道|问道|答道|叹道|赞道|赞叹道|夸赞道|惊叹道|感叹道|惊呼道|低语道|低语|嘶吼道|嘶吼|怒吼|怒斥道|怒斥|质问道|质问|质疑道|质疑|喝止|制止|打断|反驳|吐槽|宣称|宣告|宣布|惊呼|感叹|赞叹|嘲讽道|嘲讽|调侃道|打趣道|嘀咕道|嘀咕|婉拒道|放狠话道|脱口喊道|追问道|追问|反问道|反问|回应道|回应|解释道|解释|介绍道|介绍|汇报|播报|朗声说|大喊|高喊|皱眉道|脱口而出|说出|喊出|喝出|问出|口播|说|道|喊|吼|问|答|念)$/u,
      '',
    )
    .trim()
  if (!cleaned) return { kind: 'dialogue', speaker: '台词' }
  if (NARRATION_SPEAKER_RE.test(cleaned) || /画外旁白/.test(cleaned)) {
    const normalized =
      cleaned.toLowerCase() === 'vo' || /画外旁白/.test(cleaned) ? '旁白' : cleaned
    return { kind: 'narration', speaker: normalized }
  }
  if (MONOLOGUE_SPEAKER_RE.test(cleaned)) {
    return { kind: 'monologue', speaker: cleaned.toLowerCase() === 'os' ? '独白' : cleaned }
  }
  return { kind: 'dialogue', speaker: cleaned }
}

function normalizeSpokenLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function isMeaningfulSpeech(text: string): boolean {
  const cleaned = text.replace(/[“”"'「」『』{}（）()\[\]【】\s]/g, '').trim()
  if (cleaned.length < 2) return false
  if (SILENT_TEXT_RE.test(cleaned)) return false
  if (ONOMATOPOEIA_RE.test(cleaned)) return false
  return true
}

/** 判断花括号内容是否为 JSON/模板占位符而非中文台词 */
function looksLikeCodeOrPlaceholderBrace(inner: string): boolean {
  const trimmed = inner.trim()
  if (!trimmed) return true
  if (/^["']?[a-zA-Z0-9_.-]+["']?\s*[:=]/.test(trimmed)) return true
  if (/^[a-zA-Z0-9_.-]+$/.test(trimmed)) return true
  return false
}

/** 扫描提示词段落头，找出需要跳过的元信息/约束/连续性区块，以及【角色声音】/人物音色区块 */
function scanPromptSections(prompt: string): {
  excludedRanges: TextRange[]
  voiceBodies: string[]
} {
  type HeaderHit = {
    name: string
    headerStart: number
    bodyStart: number
    isBoundaryOnly?: boolean
  }
  const hits: HeaderHit[] = []

  // 1. 识别【段落名】
  const bracketRe = /【([^】\n]{1,24})】/g
  let m: RegExpExecArray | null
  while ((m = bracketRe.exec(prompt)) !== null) {
    hits.push({
      name: m[1].trim(),
      headerStart: m.index,
      bodyStart: m.index + m[0].length,
    })
  }

  // 2. 识别行首「段落名：」（如「主体与参考：」「人物音色：」「镜头1：」「第1镜：」「收束与约束：」）
  const lineHeaderRe =
    /(?:^|\n)\s*(主体与参考|场景与起始状态|人物音色|角色声音|固定声线|收束与约束|注意事项|参考职责|全局光影画风|场景布局|连续性|声音与画面约束|产品外观正向锁定|镜头\s*\d+|第\s*\d+\s*镜|分镜\s*\d+|分镜与动作|画面\s*\d+)\s*[：:]/g
  while ((m = lineHeaderRe.exec(prompt)) !== null) {
    const leadingNewline = m[0].startsWith('\n') ? 1 : 0
    hits.push({
      name: m[1].trim(),
      headerStart: m.index + leadingNewline,
      bodyStart: m.index + m[0].length,
    })
  }

  // 3. 识别时间戳行首（如「0-3.5秒：」「0–4s｜」）作为段落边界，防止前面的元信息段意外吞掉正文
  const timeHeaderRe = /(?:^|\n)\s*\d+(?:\.\d+)?\s*[-–—~至]\s*\d+(?:\.\d+)?\s*(?:秒|s|S)\s*[：:｜|]/g
  while ((m = timeHeaderRe.exec(prompt)) !== null) {
    const leadingNewline = m[0].startsWith('\n') ? 1 : 0
    hits.push({
      name: '__time__',
      headerStart: m.index + leadingNewline,
      bodyStart: m.index + m[0].length,
      isBoundaryOnly: true,
    })
  }

  hits.sort((a, b) => a.headerStart - b.headerStart)

  const excludedRanges: TextRange[] = []
  const voiceBodies: string[] = []

  for (let i = 0; i < hits.length; i += 1) {
    const curr = hits[i]
    if (curr.isBoundaryOnly) continue
    const nextStart = i + 1 < hits.length ? hits[i + 1].headerStart : prompt.length

    if (VOICE_SECTION_NAME_RE.test(curr.name)) {
      const rawVoiceBlock = prompt.slice(curr.bodyStart, nextStart)
      // 只截取真正的音色定义行，避免缺少【分镜与动作】标题时误吞后面的动作/台词正文
      const lines = rawVoiceBlock.split('\n')
      let consumedLen = 0
      const voiceLines: string[] = []
      for (let li = 0; li < lines.length; li += 1) {
        const line = lines[li]
        const trimmed = line.trim()
        if (li === 0 && !trimmed) {
          consumedLen += line.length + 1
          continue
        }
        if (!trimmed) break
        // 含引号或花括号台词的行一定是正文而不是音色声明
        if (/[“”{}]/.test(trimmed) && voiceLines.length > 0) break
        if (li > 0 && !/^[\u4e00-\u9fa5A-Za-z0-9·（()）\-\s]{1,16}[：:]/.test(trimmed)) break
        voiceLines.push(trimmed)
        consumedLen += line.length + (li < lines.length - 1 ? 1 : 0)
      }
      if (voiceLines.length > 0) {
        voiceBodies.push(voiceLines.join('\n'))
        excludedRanges.push({ start: curr.headerStart, end: curr.bodyStart + consumedLen })
      }
      continue
    }

    if (NON_SPEECH_SECTION_NAME_RE.test(curr.name)) {
      excludedRanges.push({ start: curr.headerStart, end: nextStart })
    }
  }

  return { excludedRanges, voiceBodies }
}

function isInsideRanges(offset: number, ranges: readonly TextRange[]): boolean {
  for (const r of ranges) {
    if (offset >= r.start && offset < r.end) return true
  }
  return false
}

/** 从【角色声音】/「人物音色：」/【固定声线】中解析本镜声明的发声角色清单 */
function parseDeclaredSpeakers(voiceBodies: readonly string[]): DeclaredSpeaker[] {
  const result: DeclaredSpeaker[] = []
  const seen = new Set<string>()

  const buildAliases = (name: string): string[] => {
    const aliases = [name]
    // 兼容「都市女白领」->「女白领」、「都市年轻丈夫」->「年轻丈夫」「丈夫」等简称
    const trimmedPrefix = name.replace(/^(?:都市年轻|都市|年轻|老|小)/, '')
    if (trimmedPrefix.length >= 2 && trimmedPrefix !== name) {
      aliases.push(trimmedPrefix)
    }
    if (name.length >= 4) {
      const tail2 = name.slice(-2)
      if (!aliases.includes(tail2) && !/^(?:女声|男声|声音|声线|普通|标准)$/.test(tail2)) {
        aliases.push(tail2)
      }
      const tail3 = name.slice(-3)
      if (!aliases.includes(tail3) && !/(?:女声|男声|声线)$/.test(tail3)) {
        aliases.push(tail3)
      }
    }
    return aliases
  }

  for (const body of voiceBodies) {
    // 支持同行多角色（以句号/分号/换行分隔）：「林晓梅：青年女性……。 林父：中老年男性……。」
    const speakerRe =
      /(?:^|[。\n；;]\s*)([\u4e00-\u9fa5A-Za-z0-9·]{1,10})(?:[（(][^）)\n]{0,20}[）)])?\s*[：:]/gu
    let m: RegExpExecArray | null
    while ((m = speakerRe.exec(body)) !== null) {
      const rawName = (m[1] || '').trim()
      if (!rawName || NON_SPEAKER_LABEL_RE.test(rawName)) continue
      const role = classifySpeaker(rawName)
      const canonical = role.speaker
      if (seen.has(canonical)) continue
      seen.add(canonical)
      const aliases = new Set<string>(buildAliases(rawName))
      for (const a of buildAliases(canonical)) aliases.add(a)
      result.push({
        name: canonical,
        kind: role.kind,
        aliases: [...aliases].sort((a, b) => b.length - a.length),
      })
    }
  }

  return result
}

/** 提取引号前当前镜/当前句上下文，用于反推主语说话人 */
function extractCurrentClauseBefore(prompt: string, quoteStart: number): { localClause: string; lineClause: string } {
  const windowStart = Math.max(0, quoteStart - 180)
  const slice = prompt.slice(windowStart, quoteStart)
  const lastNewline = slice.lastIndexOf('\n')
  const lineClause = lastNewline >= 0 ? slice.slice(lastNewline + 1) : slice
  // 先遮罩已闭合的引号/花括号内容，避免被上一句台词内部的「！」「？」「。」误截断
  const maskedLine = lineClause.replace(/“[^”\n]*”|\{[^}\n]*\}/g, (m) => ' '.repeat(m.length))
  const boundaries = [
    maskedLine.lastIndexOf('。'),
    maskedLine.lastIndexOf('；'),
    maskedLine.lastIndexOf('！'),
    maskedLine.lastIndexOf('？'),
  ]
  const lastBreak = Math.max(...boundaries)
  const localClause = lastBreak >= 0 ? lineClause.slice(lastBreak + 1) : lineClause
  return {
    localClause: localClause.trim().length >= 8 ? localClause : lineClause,
    lineClause,
  }
}

/** 在给定上下文中结合已声明角色清单反推最准确的说话人 */
function resolveSpeakerFromContext(
  clauses: { localClause: string; lineClause: string },
  tail: string,
  declaredSpeakers: readonly DeclaredSpeaker[],
): { kind: DialogueEntryKind; speaker: string } {
  // 1. 优先识别显式旁白 / 画外口播
  if (/(?:画外旁白女声|画外旁白男声|画外旁白|旁白|解说|说书人)/.test(tail)) {
    return { kind: 'narration', speaker: '旁白' }
  }

  // 2. 判断是否带独白 / 心声 / 画外修饰
  const isMonologueCue = /(?:内心独白|独白|心声|内心OS|内心os|自言自语)/.test(tail)
  const isOffscreenCue = /(?:画外音|画外自然衔接|画外)/.test(tail)

  const stripListeners = (text: string) =>
    text
      .replace(/“[^”\n]*”|\{[^}\n]*\}/g, ' ')
      .replace(/[（(][^）)\n]{0,36}[）)]/g, ' ')
      .replace(LISTENER_CLAUSE_RE, ' ')

  const localSubjectClause = stripListeners(clauses.localClause)
  const lineSubjectClause = stripListeners(clauses.lineClause)

  if (declaredSpeakers.length > 0) {
    const findDeclaredIn = (text: string): DeclaredSpeaker | null => {
      let bestMatch: { speaker: DeclaredSpeaker; index: number } | null = null
      for (const ds of declaredSpeakers) {
        for (const alias of ds.aliases) {
          const idx = text.lastIndexOf(alias)
          if (idx >= 0 && (!bestMatch || idx > bestMatch.index)) {
            bestMatch = { speaker: ds, index: idx }
          }
        }
      }
      return bestMatch?.speaker ?? null
    }

    const matched = findDeclaredIn(localSubjectClause) ?? findDeclaredIn(lineSubjectClause)
    if (matched) {
      const kind: DialogueEntryKind = isMonologueCue
        ? 'monologue'
        : isOffscreenCue
          ? 'narration'
          : matched.kind
      return { kind, speaker: matched.name }
    }
    // 本镜只声明了唯一说话人时直接归属该角色
    if (declaredSpeakers.length === 1) {
      const only = declaredSpeakers[0]
      const kind: DialogueEntryKind = isMonologueCue
        ? 'monologue'
        : isOffscreenCue
          ? 'narration'
          : only.kind
      return { kind, speaker: only.name }
    }
  }

  if (isMonologueCue) return { kind: 'monologue', speaker: '独白' }
  if (isOffscreenCue) return { kind: 'narration', speaker: '旁白' }

  // 4. 无声明音色表时，从紧邻动词前或分句开头抓取说话人称呼（如「老马（激昂）喊道：“...”」「陆经理质疑：“...”」）
  const inlineSubject = localSubjectClause.match(
    /(?:^|[，,：:｜|\s\]】])(?:切|拍|切拍|中近景拍|近景拍|特写拍|中景拍|双人中近景[，,]?\s*)?([\u4e00-\u9fa5A-Za-z0-9·]{2,6})\s*(?:边|一边|正|低声|大声|沉声|冷声|厉声|高声|轻声|情绪|激动|笑着|冷笑|冷哼|皱眉|愤怒|急切|温和|真诚|坦诚|豪迈|爽快|轻柔|起身|抬头|转头|面向|开口|脱口|喝止|制止|打断|反驳|说道|喊道|吼道|喝道|问道|答道|质疑|质问|惊呼|感叹|赞叹|大喊|高喊|说|喊|问)/u,
  )
  if (inlineSubject?.[1] && !NON_SPEAKER_LABEL_RE.test(inlineSubject[1])) {
    return classifySpeaker(inlineSubject[1])
  }

  return { kind: 'dialogue', speaker: '台词' }
}

function detectSpeakerCueBeforeQuote(
  prompt: string,
  quoteStart: number,
  openQuote: string,
  innerText: string,
  declaredSpeakers: readonly DeclaredSpeaker[],
): { kind: DialogueEntryKind; speaker: string } | null {
  const tail = prompt.slice(Math.max(0, quoteStart - 64), quoteStart)
  if (!tail.trim()) return null
  if (NON_SPEECH_CUE_RE.test(tail)) return null

  const clauses = extractCurrentClauseBefore(prompt, quoteStart)

  // 0. Seedance / 镜流花括号 {...} 专属台词定界符：在非元信息区且内容为中文口语时直接提取（不依赖穷举动词表，如「沉声喝止{...}」「冷冷打断{...}」）
  if (openQuote === '{') {
    if (looksLikeCodeOrPlaceholderBrace(innerText)) return null
    return resolveSpeakerFromContext(clauses, tail, declaredSpeakers)
  }

  // 1. 强发声动词/口播/完整台词后缀（覆盖「说道」「质问道」「沉声喝止」「说出完整台词：“...”」「口播：“...”」「说出前半句：“...”」「说出“...”」）
  if (SPEECH_VERB_TAIL_RE.test(tail)) {
    return resolveSpeakerFromContext(clauses, tail, declaredSpeakers)
  }

  // 2. 显式「说话人（情绪）：」紧跟引号（如「老马：“...”」「旁白（低沉）：“...”」）
  const explicitMatch = tail.match(
    /(?:^|[，,。；;！!？?\n\s\]】])(画外旁白女声|画外旁白男声|画外旁白|旁白|画外音|解说|说书人|内心独白|独白|心声|内心OS|OS|os|[\u4e00-\u9fa5A-Za-z0-9·]{1,8})(?:[（(][^）)\n]{1,28}[）)])?\s*[：:]\s*$/u,
  )
  if (explicitMatch?.[1]) {
    const candidate = explicitMatch[1].trim()
    if (!NON_SPEAKER_LABEL_RE.test(candidate)) {
      if (
        openQuote !== '「' ||
        NARRATION_SPEAKER_RE.test(candidate) ||
        MONOLOGUE_SPEAKER_RE.test(candidate) ||
        declaredSpeakers.some((d) => d.aliases.includes(candidate))
      ) {
        return classifySpeaker(candidate)
      }
    }
  }

  // 3. 段落头直引（如「【旁白】“……”」「【台词】“……”」）
  const tagMatch = tail.match(/【(台词|对白|旁白|独白|内心独白|画外音|口播|配音)[^】\n]{0,8}】\s*[：:]?\s*$/)
  if (tagMatch?.[1]) {
    return classifySpeaker(tagMatch[1])
  }

  // 4. 通用「……：“……”」兜底：在动作/分镜正文里，只要冒号后紧跟中文双引号、且不是画面/印刷/标签类冒号，直接识别为口语台词（兜底 AI 任意创新动词，如「豪迈抛钩：“...”」「霸气放话：“...”」「0-4秒：“...”」）
  if (openQuote === '“' && /[：:]\s*$/.test(tail) && !VISUAL_COLON_LABEL_RE.test(tail)) {
    const pureChars = innerText.replace(/[\s，,。\.！!？?；;：:、…—\-]/g, '')
    const hasChinese = /[\u4e00-\u9fa5]/.test(pureChars)
    if (hasChinese && pureChars.length >= 4) {
      return resolveSpeakerFromContext(clauses, tail, declaredSpeakers)
    }
  }

  return null
}

/**
 * 零成本本地提取器：从视频提示词正文解析出所有台词 / 旁白 / 独白条目，并记录原文引号偏移以便原地回写。
 * 兼容：
 * - 商业短剧 Seedance 花括号格式「说道{...}」「质问道{...}」「沉声喝止{...}」（任意前置动词均自动识别）
 * - 漫剧/带货版「说出完整台词：“...”」「说出前半句/后半句/中段/尾句：“...”」「喊出/质问/惊呼完整台词：“...”」
 * - 视频复刻口播格式「画外旁白女声...口播：“...”」
 * - 通用冒号直引「任意动作动词：“...”」「0-4秒：“...”」「角色：“...”」「【台词/旁白】...」
 */
export function extractDialogueEntriesFromPrompt(prompt: string): ExtractedDialogueEntry[] {
  if (!prompt || !prompt.trim()) return []
  const entries: ExtractedDialogueEntry[] = []
  const seenKeys = new Set<string>()

  const { excludedRanges, voiceBodies } = scanPromptSections(prompt)
  const declaredSpeakers = parseDeclaredSpeakers(voiceBodies)

  const pushEntry = (entry: ExtractedDialogueEntry) => {
    const cleaned = normalizeSpokenLine(entry.text)
    if (!isMeaningfulSpeech(cleaned)) return
    const key = `${entry.kind}:${cleaned}`
    if (seenKeys.has(key)) return
    seenKeys.add(key)
    entries.push({ ...entry, text: cleaned })
  }

  // 第一遍：扫描全篇中带发声线索的引号/花括号台词（保留原文偏移，支持原地替换）
  const quoteRegex = /“([^”\n]{2,320})”|\{([^}\n]{2,320})\}|「([^」\n]{2,320})」|"([^"\n]{2,320})"/g
  let qMatch: RegExpExecArray | null
  while ((qMatch = quoteRegex.exec(prompt)) !== null) {
    const rawQuoted = qMatch[0]
    const inner = qMatch[1] ?? qMatch[2] ?? qMatch[3] ?? qMatch[4] ?? ''
    const start = qMatch.index
    const end = start + rawQuoted.length
    if (isInsideRanges(start, excludedRanges)) continue

    // 排除紧跟「地/的」的拟声词（如「“砰”地重重敲击」「“咚”地丢回木筐」）
    const nextChar = prompt[end] || ''
    if ((nextChar === '地' || nextChar === '的') && inner.length <= 6) continue

    const openQuote = rawQuoted[0]
    const closeQuote = rawQuoted[rawQuoted.length - 1]
    const cue = detectSpeakerCueBeforeQuote(prompt, start, openQuote, inner, declaredSpeakers)
    if (!cue) continue

    pushEntry({
      kind: cue.kind,
      speaker: cue.speaker,
      text: inner,
      rawQuoted,
      rawQuoteStart: start,
      rawQuoteEnd: end,
      openQuote,
      closeQuote,
    })
  }

  // 第二遍：扫描显式【台词】【旁白】【独白】段落中不带引号的纯文本行
  SPEECH_SECTION_HEADER_RE.lastIndex = 0
  let sMatch: RegExpExecArray | null
  while ((sMatch = SPEECH_SECTION_HEADER_RE.exec(prompt)) !== null) {
    const sectionTag = sMatch[1] || '台词'
    const bodyStart = sMatch.index + sMatch[0].length
    const nextHeaderOffset = prompt.slice(bodyStart).search(/\n?\s*【[^】\n]{1,20}】/)
    const sectionBody =
      nextHeaderOffset >= 0 ? prompt.slice(bodyStart, bodyStart + nextHeaderOffset) : prompt.slice(bodyStart)
    const lines = sectionBody
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)

    const defaultRole = classifySpeaker(sectionTag)
    for (const line of lines) {
      if (SILENT_TEXT_RE.test(line)) continue
      const quotedInLine = line.match(/[“「{"]([^”」"}]{2,320})[”」}"]/)
      if (quotedInLine) {
        const qNorm = normalizeSpokenLine(quotedInLine[1])
        if (seenKeys.has(`dialogue:${qNorm}`) || seenKeys.has(`narration:${qNorm}`) || seenKeys.has(`monologue:${qNorm}`)) {
          continue
        }
      }
      const colonLine = line.match(
        /^(?:[-•*]\s*)?(?:\[[^\]]{1,16}\]\s*)?(旁白|画外音|解说|说书人|内心独白|独白|心声|OS|os|[\u4e00-\u9fa5A-Za-z0-9·]{1,8})(?:[（(][^）)]{1,20}[）)])?\s*[：:]\s*(.+)$/u,
      )
      if (colonLine?.[1] && colonLine[2]) {
        const speakerRole = classifySpeaker(colonLine[1])
        const text = colonLine[2].replace(/^[“「{"]|[”」}"]$/g, '').trim()
        pushEntry({ kind: speakerRole.kind, speaker: speakerRole.speaker, text })
      } else if (!/[“「{"]/.test(line)) {
        const cleanedLine = line.replace(/^[-•*]\s*/, '').trim()
        pushEntry({ kind: defaultRole.kind, speaker: defaultRole.speaker, text: cleanedLine })
      }
    }
  }

  return entries
}

/** 将结构化台词格式化为多行可读文本，存入 node.data.shotScript */
export function formatDialogueEntries(entries: readonly ExtractedDialogueEntry[]): string {
  return entries
    .map((entry) => {
      const speaker = entry.speaker.trim()
      if (!speaker || speaker === '台词') return entry.text.trim()
      return `${speaker}：${entry.text.trim()}`
    })
    .filter(Boolean)
    .join('\n')
}

/** 从提示词直接提取标准台词文本（若无台词返回空串） */
export function extractDialogueTextFromPrompt(prompt: string): string {
  return formatDialogueEntries(extractDialogueEntriesFromPrompt(prompt))
}

/** 解析用户编辑或节点保存的多行台词文本，供徽标展示与语速校验 */
export function parseDialogueText(raw: string): ExtractedDialogueEntry[] {
  const trimmed = raw.trim()
  if (!trimmed || trimmed === EMPTY_DIALOGUE_PLACEHOLDER || SILENT_TEXT_RE.test(trimmed)) return []
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const out: ExtractedDialogueEntry[] = []
  for (const line of lines) {
    if (SILENT_TEXT_RE.test(line)) continue
    const match = line.match(
      /^(?:[-•*]\s*)?(画外旁白女声|画外旁白男声|画外旁白|旁白|画外音|解说|说书人|内心独白|独白|心声|OS|os|[\u4e00-\u9fa5A-Za-z0-9·]{1,8})(?:[（(][^）)]{1,20}[）)])?\s*[：:]\s*(.+)$/u,
    )
    if (match?.[1] && match[2]) {
      const role = classifySpeaker(match[1])
      const text = match[2].replace(/^[“「{"]|[”」}"]$/g, '').trim()
      if (text) out.push({ kind: role.kind, speaker: role.speaker, text })
    } else {
      const text = line.replace(/^[“「{"]|[”」}"]$/g, '').trim()
      if (text) out.push({ kind: 'dialogue', speaker: '台词', text })
    }
  }
  return out
}

/** 计算纯口播字数与估算时长（默认 4.5 字/秒），用于节奏/超时预警 */
export function estimateDialogueSpeechStats(
  dialogueText: string,
  targetDurationSec: number,
  charsPerSec = DEFAULT_SPEECH_CHARS_PER_SEC,
): DialogueSpeechStats {
  const entries = parseDialogueText(dialogueText)
  let spokenChars = 0
  for (const entry of entries) {
    // 去掉括号内的情绪/动作提示，只统计真正开口念的字数
    const pure = entry.text
      .replace(/[（(][^）)]*[）)]/g, '')
      .replace(/[\s，,。\.！!？?；;：:、…—\-“”"'「」『』{}《》<>【】\[\]]/g, '')
    spokenChars += pure.length
  }
  const estimatedSec = spokenChars > 0 ? Math.round((spokenChars / charsPerSec) * 10) / 10 : 0
  const overtime = targetDurationSec > 0 && estimatedSec > targetDurationSec + 0.8
  return { spokenChars, estimatedSec, overtime }
}

/**
 * 双向精准回写：把用户在台词框里修改/新增的台词同步回视频提示词。
 * - 若原提示词中存在一一对应的引号/花括号台词，原地精准替换内容，保留原定界符（“...” 或 {...}），不破坏画面、光影与运镜描述；
 * - 若新增了原本没有的台词或增删了句数，自动维护末尾【台词/旁白】段落。
 */
export function syncDialogueIntoPrompt(
  originalPrompt: string,
  nextDialogueText: string,
): { prompt: string; changed: boolean } {
  const nextEntries = parseDialogueText(nextDialogueText)
  const promptEntries = extractDialogueEntriesFromPrompt(originalPrompt)
  const replaceable = promptEntries.filter(
    (
      item,
    ): item is Required<
      Pick<ExtractedDialogueEntry, 'rawQuoteStart' | 'rawQuoteEnd' | 'openQuote' | 'closeQuote'>
    > &
      ExtractedDialogueEntry =>
      typeof item.rawQuoteStart === 'number' &&
      typeof item.rawQuoteEnd === 'number' &&
      typeof item.openQuote === 'string' &&
      typeof item.closeQuote === 'string',
  )

  // 情况 1：句数一致且原提示词每一句都有明确引号/花括号锚点 -> 倒序原地精准替换
  if (replaceable.length > 0 && replaceable.length === nextEntries.length && replaceable.length === promptEntries.length) {
    let updated = originalPrompt
    let changed = false
    for (let i = replaceable.length - 1; i >= 0; i -= 1) {
      const target = replaceable[i]
      const nextLine = nextEntries[i]
      if (target.text !== nextLine.text) {
        const replacement = `${target.openQuote}${nextLine.text}${target.closeQuote}`
        updated = updated.slice(0, target.rawQuoteStart) + replacement + updated.slice(target.rawQuoteEnd)
        changed = true
      }
    }
    return { prompt: updated, changed }
  }

  // 情况 2：原提示词含独立【台词/旁白】尾段，或需要新增/更新该段落
  const existingBlockRe = /\n*【(?:台词\/旁白|台词|旁白|独白)】[\s\S]*$/
  const formattedBlock = nextEntries.length
    ? `\n\n【台词/旁白】\n${nextEntries
        .map((e) => `${e.speaker === '台词' ? '角色' : e.speaker}：“${e.text}”`)
        .join('\n')}`
    : ''

  if (existingBlockRe.test(originalPrompt)) {
    const updated = `${originalPrompt.replace(existingBlockRe, '').trimEnd()}${formattedBlock}`
    return { prompt: updated, changed: updated !== originalPrompt }
  }

  // 情况 3：部分引号/花括号句仍可原地替换，多余新句追加到末尾【台词/旁白】
  if (replaceable.length > 0 && nextEntries.length > replaceable.length) {
    let updated = originalPrompt
    for (let i = replaceable.length - 1; i >= 0; i -= 1) {
      const target = replaceable[i]
      const nextLine = nextEntries[i]
      if (target.text !== nextLine.text) {
        const replacement = `${target.openQuote}${nextLine.text}${target.closeQuote}`
        updated = updated.slice(0, target.rawQuoteStart) + replacement + updated.slice(target.rawQuoteEnd)
      }
    }
    const extraLines = nextEntries.slice(replaceable.length)
    const extraBlock = `\n\n【台词/旁白】\n${extraLines
      .map((e) => `${e.speaker === '台词' ? '角色' : e.speaker}：“${e.text}”`)
      .join('\n')}`
    const finalPrompt = `${updated.trimEnd()}${extraBlock}`
    return { prompt: finalPrompt, changed: finalPrompt !== originalPrompt }
  }

  // 情况 4：原本纯画面镜，新加了台词
  if (nextEntries.length > 0) {
    const finalPrompt = `${originalPrompt.trimEnd()}${formattedBlock}`
    return { prompt: finalPrompt, changed: finalPrompt !== originalPrompt }
  }

  return { prompt: originalPrompt, changed: false }
}
