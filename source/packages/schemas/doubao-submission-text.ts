type Reference = { name: string; url: string }
export type DoubaoReferenceMention = {token:string;url:string}

export const DOUBAO_REFERENCE_HEADING = '【参考图片对应关系】'
export const DOUBAO_REFERENCE_FOOTER = '以上编号对应本次上传图片的先后顺序；各图仅参考说明的主体与用途。'
const LEGACY_REFERENCE_FOOTER = '以上编号对应本次上传图片的先后顺序。每张图只约束标注的主体或空间及用途，不继承无关背景、人物、宠物和道具，不把单体资产图误当首帧构图。下方正文中同名对象使用对应参考图。'

/** Remove only the exact machine-owned envelope; the screenplay body is untouched. */
export function splitDoubaoReferenceLegend(prompt: string): { body: string; lines: string[] } {
  if (!prompt.startsWith(DOUBAO_REFERENCE_HEADING + '\n')) return { body: prompt, lines: [] }
  for (const footer of [DOUBAO_REFERENCE_FOOTER, LEGACY_REFERENCE_FOOTER]) {
    const end = prompt.indexOf('\n' + footer + '\n\n')
    if (end < 0) continue
    return { body: prompt.slice(end + footer.length + 3), lines: prompt.slice(DOUBAO_REFERENCE_HEADING.length + 1, end).split('\n') }
  }
  const separator = prompt.indexOf('\n\n')
  if (separator >= 0) return { body: prompt.slice(separator + 2), lines: prompt.slice(DOUBAO_REFERENCE_HEADING.length + 1, separator).split('\n') }
  return { body: prompt, lines: [] }
}

const WORKFLOW_NOTE_PAREN_RE = /[（(][^（）()]*?(?:导入后|资产生图|请上传|直接上传|上传替换|无需生图|一键生成|本地图|分镜表|视频与审片)[^（）()]*?[）)]/gu

/** 过滤仅面向工作台操作者的括号提示（如“导入后请在②资产生图直接上传替换”），避免带入豆包视频提示词 */
export function sanitizeDoubaoReferenceCaption(raw: string): string {
  const cleaned = raw
    .replace(/[\r\n]+/g, ' ')
    .replace(WORKFLOW_NOTE_PAREN_RE, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/([；;：:])\s*(?=[；;]|$)/g, '')
    .replace(/[；;]\s*用途[：:]\s*$/u, '')
    .trim()
  return cleaned || raw.replace(/[\r\n]+/g, ' ').trim()
}

export function withDoubaoReferenceLegend(prompt: string, images: readonly Reference[]): string {
  const { body } = splitDoubaoReferenceLegend(prompt)
  if (!images.length) return body
  const lines = images.map((image, index) => `图片${index + 1}：${sanitizeDoubaoReferenceCaption(image.name)}`)
  return `${DOUBAO_REFERENCE_HEADING}\n${lines.join('\n')}\n${DOUBAO_REFERENCE_FOOTER}\n\n${body}`
}

/** Attachment array order is the only image numbering authority. */
export function buildDoubaoSubmissionText(prompt: string, images: readonly Reference[], mentions:readonly DoubaoReferenceMention[]=[],_inline=false): string {
  const screenplay = splitDoubaoReferenceLegend(prompt).body
  if (!images.length) return screenplay
  const aliases=new Map<string,Set<string>>()
  for(const mention of mentions){const urls=aliases.get(mention.token.toLowerCase())??new Set<string>();urls.add(mention.url);aliases.set(mention.token.toLowerCase(),urls)}
  const body=screenplay.replace(/@[^\s@]+/g,raw=>{
    const token=raw.slice(1).replace(/[，。！？、；：,.!?;:)\]】》〉'"`]+$/gu,''),urls=aliases.get(token.toLowerCase())
    if(urls?.size!==1)return raw
    const index=images.findIndex(image=>urls.has(image.url));return index<0?raw:`图片${index+1}${raw.slice(token.length+1)}`
  })
  return withDoubaoReferenceLegend(body, images)
}
