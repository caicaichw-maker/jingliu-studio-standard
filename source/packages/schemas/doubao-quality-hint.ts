const audioRequirement = '无背景音乐/BGM/配乐；保留人声、环境声和本段必要动作音效'
const audioSuffix = `\n\n【声音要求】\n${audioRequirement}。`
const qualityHeader = '\n\n【视频画质要求】\n'
const platformQualityRequirement = '高清、1080P、60fps、电影级、细节丰富、锐化清晰'
const qualityRequirement = '以8K级精细质感为目标。主体对焦准确，近景五官、发丝、衣料纹理和道具边缘清楚可辨，运动中保持主体轮廓与细节稳定。保留镜头设定的景深和画风，避免细节涂抹、拖影、锯齿、压缩块和过度锐化。'
const previousQualityRequirement = '追求8K级精细质感，增强整体清晰度，保留自然、清楚的面部五官与肤质细节，边缘干净，运动中的主体持续清晰、帧间细节稳定。避免模糊、锯齿、像素化、压缩伪影和过度锐化；输出连续动态视频。'
const sizes720p: Record<string, string> = {
  '16:9': '1280×720', '9:16': '720×1280', '1:1': '720×720', '4:3': '960×720', '3:4': '720×960',
}

function resolutionHint(ratio: string, size: string): string {
  return `目标分辨率720P（${size}），保持${ratio}画幅。`
}

// Match only text emitted by the app, including snapshots saved with the older wording.
const generatedQualitySuffixes = [
  qualityHeader + platformQualityRequirement,
  qualityHeader + qualityRequirement,
  ...Object.entries(sizes720p).flatMap(([ratio, size]) => {
    const prefix = qualityHeader + resolutionHint(ratio, size)
    return [prefix + qualityRequirement, prefix + previousQualityRequirement]
  }),
]

export function defaultDoubaoOutputHints(resolution: unknown, ratio: string): string {
  if (resolution !== '720p') return (qualityHeader + platformQualityRequirement + audioSuffix).trim()
  const size = sizes720p[ratio]
  if (!size) throw new Error('720P 高清提示缺少有效画幅')
  return (qualityHeader + resolutionHint(ratio, size) + qualityRequirement + audioSuffix).trim()
}

/** The override replaces the automatic footer. An empty override omits it. */
export function appendDoubaoOutputHints(prompt: string, resolution: unknown, ratio: string, override?: string): string {
  const withoutAudio = prompt.endsWith(audioSuffix) ? prompt.slice(0, -audioSuffix.length) : prompt
  const previousSuffix = generatedQualitySuffixes.find((suffix) => withoutAudio.endsWith(suffix))
  let result = previousSuffix ? withoutAudio.slice(0, -previousSuffix.length) : prompt
  if (override === undefined) {
    if (result.endsWith(audioSuffix)) result = result.slice(0, -audioSuffix.length)
    // A plus author may already end with this exact shared instruction.
    for (const ending of [audioRequirement + '。', audioRequirement]) {
      if (result.endsWith(ending)) { result = result.slice(0, -ending.length).trimEnd(); break }
    }
  }
  const hints = override === undefined ? defaultDoubaoOutputHints(resolution, ratio) : override.trim()
  return hints ? result + '\n\n' + hints : result
}
