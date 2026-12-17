import realMSquareImg from './face-presets/real-m-square.jpg'
import realMWeatheredImg from './face-presets/real-m-weathered.jpg'
import realFCoolImg from './face-presets/real-f-cool.jpg'
import realFWarmImg from './face-presets/real-f-warm.jpg'
import cgMHeroImg from './face-presets/cg-m-hero.jpg'
import cgFIceImg from './face-presets/cg-f-ice.jpg'
import cgFSweetImg from './face-presets/cg-f-sweet.jpg'
import cgMChibiImg from './face-presets/cg-m-chibi.jpg'
import animeFClassicImg from './face-presets/anime-f-classic.jpg'
import animeFYouthImg from './face-presets/anime-f-youth.jpg'
import animeFNoirImg from './face-presets/anime-f-noir.jpg'
import animeMKnightImg from './face-presets/anime-m-knight.jpg'

export type FacePresetStyle = 'realistic' | 'cg' | 'anime'
export type FacePresetGender = 'male' | 'female' | 'child'

export type BuiltinFacePreset = {
  id: string
  name: string
  style: FacePresetStyle
  gender: FacePresetGender
  summary: string
  facePrompt: string
  imageUrl: string
  builtin: true
}

export type CustomFacePreset = {
  id: string
  name: string
  style: FacePresetStyle | 'custom'
  imageUrl: string
  createdAt: number
  builtin?: false
}

export type FaceTraitOption = {
  id: string
  label: string
  promptText: string
}

export type FaceTraitGroup = {
  id: string
  title: string
  hint: string
  multi: boolean
  options: FaceTraitOption[]
}

export type FaceRolePreset = {
  id: string
  name: string
  badge: string
  traitIds: string[]
}

export const FACE_STYLE_LABELS: Record<FacePresetStyle, string> = {
  realistic: '写实真人',
  cg: '3D CG',
  anime: '国漫 2D',
}

/** 内置精选三大画风 AI 虚构基准参考脸（离线打包，零真实肖像权风险） */
export const BUILTIN_FACE_PRESETS: readonly BuiltinFacePreset[] = [
  // ── 写实真人 ──
  {
    id: 'real-m-square',
    name: '方颌硬朗男',
    style: 'realistic',
    gender: 'male',
    summary: '32岁 · 方颌浓眉 · 硬汉 / 老兵 / 实干男主',
    facePrompt: '方正硬朗国字下颌，浓密自然平眉，深邃沉稳双眼，高挺直鼻梁，自然真实肤质带轻微下颌青茬，利落偏分黑短发',
    imageUrl: realMSquareImg,
    builtin: true,
  },
  {
    id: 'real-m-weathered',
    name: '风霜沧桑大叔',
    style: 'realistic',
    gender: 'male',
    summary: '48岁 · 晒黑风霜纹 · 果农 / 父亲 / 老戏骨',
    facePrompt: '宽厚方圆脸型，晒黑风霜肤质带清晰眼尾纹与抬头纹，浓密微白粗眉，朴实坚毅双眼，短寸花白黑发配络腮短胡茬',
    imageUrl: realMWeatheredImg,
    builtin: true,
  },
  {
    id: 'real-f-cool',
    name: '清冷骨相女主',
    style: 'realistic',
    gender: 'female',
    summary: '26岁 · 立体鹅蛋骨相 · 干练 / 古装清冷女主',
    facePrompt: '轮廓利落鹅蛋脸，纤细英气直眉，清澈杏眼，高挺秀气鼻梁，自然克制淡妆与真实肤质，利落盘发留鬓角碎发',
    imageUrl: realFCoolImg,
    builtin: true,
  },
  {
    id: 'real-f-warm',
    name: '温润知性女主',
    style: 'realistic',
    gender: 'female',
    summary: '25岁 · 柔和圆润鹅蛋脸 · 民国 / 温婉女主',
    facePrompt: '柔和饱满鹅蛋脸，自然微弯柳叶眉，温润明亮大眼，小巧圆润鼻头，自然饱满红唇，微卷复古低盘发',
    imageUrl: realFWarmImg,
    builtin: true,
  },

  // ── 3D CG ──
  {
    id: 'cg-m-hero',
    name: '冷峻剑眉男主',
    style: 'cg',
    gender: 'male',
    summary: '3D国风 · 剑眉高鼻 · 玄幻 / 暗黑冷面男主',
    facePrompt: '3D国风立体棱角下颌线，凌厉剑眉，深邃锐利眼眸，高挺立体直鼻，高束长发配额前凌乱碎发',
    imageUrl: cgMHeroImg,
    builtin: true,
  },
  {
    id: 'cg-f-ice',
    name: '仙侠高冷御姐',
    style: 'cg',
    gender: 'female',
    summary: '3D仙侠 · 微挑凤眼 · 高冷仙子 / 霸气御姐',
    facePrompt: '3D精致立体小V骨相，微挑丹凤眼配清晰眼线，挺翘小鼻，清冷薄唇，高颅顶飘逸长发配轻盈中分碎发',
    imageUrl: cgFIceImg,
    builtin: true,
  },
  {
    id: 'cg-f-sweet',
    name: '灵动工坊少女',
    style: 'cg',
    gender: 'female',
    summary: '3D治愈 · 杏圆大眼 · 灵动师妹 / 元气女主',
    facePrompt: '3D圆润灵动瓜子脸，大而明亮琥珀圆眼，软萌微翘小鼻，温和笑唇配淡淡腮红，自然高丸子头留两侧碎发',
    imageUrl: cgFSweetImg,
    builtin: true,
  },
  {
    id: 'cg-m-chibi',
    name: 'Q版元气萌童',
    style: 'cg',
    gender: 'child',
    summary: '3D Q版 · 圆脸大眼 · 儿童 / 萌系小师弟',
    facePrompt: '3D幼态饱满圆脸，超大明亮清澈圆眼，小巧圆润鼻头，灿烂露齿笑，蓬松棕色小揪揪发髻配自然中分刘海',
    imageUrl: cgMChibiImg,
    builtin: true,
  },

  // ── 国漫 2D ──
  {
    id: 'anime-f-classic',
    name: '典雅国风女主',
    style: 'anime',
    gender: 'female',
    summary: '国漫水墨 · 柳叶眉杏眼 · 古风 / 仙侠女主',
    facePrompt: '国漫柔和清秀鹅蛋脸，纤细柳叶眉，含情明亮杏眼，秀气直鼻与柔润朱唇，黑长直半束发留两侧长碎发',
    imageUrl: animeFClassicImg,
    builtin: true,
  },
  {
    id: 'anime-f-youth',
    name: '元气短发女主',
    style: 'anime',
    gender: 'female',
    summary: '2D青春 · 齐耳波波短发 · 都市 / 轻喜女主',
    facePrompt: '2D精致小巧圆润瓜子脸，清澈琥珀大眼带高光，小巧鼻梁，自然温柔微笑唇，蓬松齐耳棕色波波短发配轻盈碎刘海',
    imageUrl: animeFYouthImg,
    builtin: true,
  },
  {
    id: 'anime-f-noir',
    name: '冷冽悬疑御姐',
    style: 'anime',
    gender: 'female',
    summary: '2D都市 · 锐利眼线 · 悬疑女主 / 高冷反派',
    facePrompt: '2D削瘦锐利下颌轮廓，细长凌厉冷眸配浓密下睫毛，高挺窄鼻，清冷薄唇，凌乱湿感高马尾黑发配垂落侧碎发',
    imageUrl: animeFNoirImg,
    builtin: true,
  },
  {
    id: 'anime-m-knight',
    name: '粗犷江湖侠客',
    style: 'anime',
    gender: 'male',
    summary: '2D武侠 · 浓眉硬颌 · 豪迈侠客 / 热血男主',
    facePrompt: '2D棱角分明硬朗方颌，粗浓剑眉配锐利目光，高直鼻梁，麦色肌肤带细微沧桑胡茬，高束凌乱黑长发',
    imageUrl: animeMKnightImg,
    builtin: true,
  },
]

/** 5 组可视化中文「捏五官 / 发型」模块化词卡 */
export const FACE_TRAIT_GROUPS: readonly FaceTraitGroup[] = [
  {
    id: 'face-shape',
    title: '脸型骨相',
    hint: '单选 · 决定第一眼轮廓不撞脸',
    multi: false,
    options: [
      { id: 'shape-square', label: '方颌国字脸', promptText: '宽阔方正国字颌线，骨感硬朗' },
      { id: 'shape-oblong', label: '棱角长方脸', promptText: '棱角分明的修长方脸，下颌线条干脆' },
      { id: 'shape-gaunt', label: '削瘦高颧骨', promptText: '脸颊略削瘦，颧骨线条清晰有精明感' },
      { id: 'shape-oval', label: '端方鹅蛋脸', promptText: '轮廓利落端正的鹅蛋脸，比例自然耐看' },
      { id: 'shape-v', label: '小巧立体V脸', promptText: '精致立体小V骨相，下巴小巧清晰' },
      { id: 'shape-round', label: '圆润饱满圆脸', promptText: '圆润饱满短圆脸，两颊柔和有亲和力' },
      { id: 'shape-chubby', label: '幼态圆润童颜', promptText: '幼态饱满圆脸颊，短圆下巴显稚气' },
    ],
  },
  {
    id: 'eyes-brows',
    title: '眉眼形态',
    hint: '可多选 · 灵魂辨识度核心',
    multi: true,
    options: [
      { id: 'brow-sword', label: '浓密平剑眉', promptText: '浓密平直剑眉' },
      { id: 'brow-willow', label: '纤细柳叶眉', promptText: '纤细柔和柳叶眉' },
      { id: 'eye-phoenix', label: '细长单眼皮凤眼', promptText: '细长锐利的单眼皮凤眼，目光清冷' },
      { id: 'eye-deep', label: '深邃内双稳重眼', promptText: '深眼窝内双稳重眼眸，眼神沉静坚毅' },
      { id: 'eye-almond', label: '清亮圆杏眼', promptText: '清澈明亮的圆杏眼' },
      { id: 'eye-fox', label: '微挑狐狸眼', promptText: '眼尾微挑的魅惑狐狸眼' },
      { id: 'eye-droopy', label: '温和微垂眼', promptText: '眼角微垂的温和眼神，显敦厚亲切' },
      { id: 'eye-aegyo', label: '自然卧蚕', promptText: '笑时带自然饱满卧蚕' },
    ],
  },
  {
    id: 'nose-lips',
    title: '鼻唇特征',
    hint: '可多选 · 打破网红模板鼻唇',
    multi: true,
    options: [
      { id: 'nose-straight', label: '高挺直鼻梁', promptText: '高挺笔直的鼻梁' },
      { id: 'nose-cute', label: '小巧微翘鼻', promptText: '秀气小巧的微翘鼻尖' },
      { id: 'nose-wide', label: '敦厚圆鼻头', promptText: '鼻翼略宽的敦厚圆润鼻头' },
      { id: 'lip-thin', label: '利落薄唇', promptText: '微抿利落的薄唇' },
      { id: 'lip-smile', label: '柔和微笑唇', promptText: '唇角微扬的自然微笑唇' },
      { id: 'lip-full', label: '厚实朴实唇', promptText: '自然微厚朴实唇形' },
    ],
  },
  {
    id: 'skin-marks',
    title: '年龄肤质与记忆点',
    hint: '可多选 · 一眼记住的关键印记',
    multi: true,
    options: [
      { id: 'skin-natural', label: '真实素颜肌理', promptText: '真实自然皮肤纹理与毛孔细节，拒绝磨皮网红感' },
      { id: 'skin-tan', label: '健康小麦肤色', promptText: '日晒健康小麦肤色' },
      { id: 'skin-weathered', label: '风霜眼尾纹', promptText: '晒黑略粗糙肤质，带真实眼尾鱼尾纹与风霜感' },
      { id: 'skin-elder', label: '清晰法令纹/银丝', promptText: '自然清晰法令纹与抬头纹，两鬓夹杂自然银丝' },
      { id: 'mark-stubble', label: '下颌青黑胡茬', promptText: '下颌与唇周带细密青黑胡茬' },
      { id: 'mark-mole', label: '眼角细小泪痣', promptText: '左眼眼尾下方一颗细小泪痣' },
      { id: 'mark-freckles', label: '鼻梁淡雀斑', promptText: '鼻梁与颧骨带少量自然浅淡雀斑' },
      { id: 'mark-scar', label: '眉骨淡旧疤', promptText: '右眉骨处一道细小浅淡旧伤疤' },
    ],
  },
  {
    id: 'hair',
    title: '发型与刘海',
    hint: '单选 · 剪影一眼区分角色',
    multi: false,
    options: [
      { id: 'hair-slick', label: '利落露额背头', promptText: '干练整洁的露额大背头黑短发' },
      { id: 'hair-buzz', label: '硬朗短寸头', promptText: '利落紧贴头皮的硬朗短寸头' },
      { id: 'hair-messy', label: '层次碎盖短发', promptText: '带自然蓬松层次的碎盖黑短发' },
      { id: 'hair-sidepart', label: '沉稳偏分短发', promptText: '自然三七偏分沉稳短发' },
      { id: 'hair-highbun', label: '高束古风发髻', promptText: '高束利落古风发髻，额角垂落两缕碎发' },
      { id: 'hair-lowpony', label: '低马尾+八字刘海', promptText: '干练低马尾配轻盈八字刘海' },
      { id: 'hair-longstraight', label: '黑长直中分', promptText: '顺滑垂坠黑长直中分长发' },
      { id: 'hair-wavy', label: '齐肩微卷锁骨发', promptText: '齐肩自然微卷锁骨发配空气刘海' },
      { id: 'hair-bob', label: '齐耳元气波波头', promptText: '蓬松齐耳波波短发配轻薄碎刘海' },
      { id: 'hair-elderbun', label: '朴实低盘发', promptText: '整齐梳于脑后的朴实低盘发' },
    ],
  },
]

/** 短剧高频角色一键骨相预设 */
export const FACE_ROLE_PRESETS: readonly FaceRolePreset[] = [
  {
    id: 'role-veteran',
    name: '退役硬汉 / 老兵',
    badge: '男主',
    traitIds: ['shape-square', 'brow-sword', 'eye-deep', 'nose-straight', 'skin-tan', 'mark-stubble', 'hair-buzz'],
  },
  {
    id: 'role-ceo',
    name: '冷峻精英 / 反派',
    badge: '商战',
    traitIds: ['shape-oblong', 'eye-phoenix', 'nose-straight', 'lip-thin', 'skin-natural', 'hair-slick'],
  },
  {
    id: 'role-farmer',
    name: '朴实风霜老农',
    badge: '长辈',
    traitIds: ['shape-square', 'eye-droopy', 'nose-wide', 'lip-full', 'skin-weathered', 'skin-elder', 'hair-buzz'],
  },
  {
    id: 'role-cool-f',
    name: '清冷干练女主',
    badge: '女主',
    traitIds: ['shape-oval', 'brow-willow', 'eye-almond', 'nose-straight', 'lip-thin', 'skin-natural', 'hair-lowpony'],
  },
  {
    id: 'role-sweet-f',
    name: '邻家少女 / 主播',
    badge: '带货',
    traitIds: ['shape-round', 'eye-almond', 'eye-aegyo', 'nose-cute', 'lip-smile', 'skin-natural', 'hair-wavy'],
  },
  {
    id: 'role-kind-mom',
    name: '温厚慈祥妈妈/奶奶',
    badge: '长辈',
    traitIds: ['shape-round', 'eye-droopy', 'nose-wide', 'lip-smile', 'skin-elder', 'hair-elderbun'],
  },
  {
    id: 'role-xianxia-m',
    name: '国风剑眉侠客',
    badge: '古风',
    traitIds: ['shape-oblong', 'brow-sword', 'eye-phoenix', 'nose-straight', 'mark-scar', 'hair-highbun'],
  },
  {
    id: 'role-ice-f',
    name: '高冷御姐 / 仙子',
    badge: '御姐',
    traitIds: ['shape-v', 'eye-fox', 'nose-cute', 'lip-thin', 'mark-mole', 'hair-longstraight'],
  },
]

const TRAIT_OPTION_MAP = new Map<string, FaceTraitOption>()
for (const group of FACE_TRAIT_GROUPS) {
  for (const opt of group.options) {
    TRAIT_OPTION_MAP.set(opt.id, opt)
  }
}

/** 将勾选的特征 ID 列表拼装成自然中文外貌描述 */
export function composeFaceTraitsSentence(selectedIds: readonly string[]): string {
  const ordered: string[] = []
  const selectedSet = new Set(selectedIds)
  for (const group of FACE_TRAIT_GROUPS) {
    for (const opt of group.options) {
      if (selectedSet.has(opt.id)) {
        ordered.push(opt.promptText)
      }
    }
  }
  return ordered.join('，')
}

const FACE_TRAITS_BLOCK_RE = /\n?【面部设定】[^\n]*/g
const FACE_REF_BLOCK_RE = /\n?【面部参考】[^\n]*/g

/**
 * 将「捏五官 / 发型」中文描述智能写入提示词：
 * - replace：原地替换已有【面部设定】段，若原提示词没有标记则在首行「图片比例：xx:xx」之后或正文末尾插入
 * - append：若已有【面部设定】则合并更新，否则优雅追加到末尾
 */
export function applyFaceTraitsToPrompt(
  originalPrompt: string,
  traitsText: string,
  mode: 'replace' | 'append' = 'replace',
): string {
  const cleanedTraits = traitsText.trim().replace(/^【面部设定】/, '').trim()
  if (!cleanedTraits) return originalPrompt
  const block = `【面部设定】${cleanedTraits}。`
  const base = originalPrompt.trim()
  if (!base) return block

  if (FACE_TRAITS_BLOCK_RE.test(base)) {
    FACE_TRAITS_BLOCK_RE.lastIndex = 0
    if (mode === 'replace') {
      return base.replace(/【面部设定】[^\n]*/, block)
    }
    return base.replace(/【面部设定】([^\n]*)/, (_m, existing: string) => {
      const prev = existing.trim().replace(/[。；，,]+$/, '')
      if (!prev) return block
      if (prev.includes(cleanedTraits)) return `【面部设定】${prev}。`
      return `【面部设定】${prev}，${cleanedTraits}。`
    })
  }
  FACE_TRAITS_BLOCK_RE.lastIndex = 0

  if (mode === 'replace') {
    const aspectLineMatch = base.match(/^(图片比例[：:][^\n]+)\n([\s\S]*)$/)
    if (aspectLineMatch) {
      return `${aspectLineMatch[1]}\n${block}\n${aspectLineMatch[2].trim()}`
    }
  }
  return `${base}\n${block}`
}

/**
 * 挂载参考脸垫图后，自动注入或原地更新「防串衣面部锚定句」，避免重复堆叠。
 */
export function upsertFaceReferenceDirective(
  originalPrompt: string,
  refIndex: number,
  faceName?: string,
): string {
  const safeIndex = Math.max(1, Math.trunc(refIndex))
  const nameTag = faceName?.trim() ? `（${faceName.trim()}）` : ''
  const directive = `【面部参考】人物面部骨相、脸型轮廓与五官神态严格参照图${safeIndex}${nameTag}，保持本角色原有服装、配饰、场景与整体构图，不照搬图${safeIndex}的衣着与背景。`
  const base = originalPrompt.trim()
  if (!base) return directive
  if (/【面部参考】[^\n]*/.test(base)) {
    return base.replace(/【面部参考】[^\n]*/, directive)
  }
  const aspectLineMatch = base.match(/^(图片比例[：:][^\n]+)\n([\s\S]*)$/)
  if (aspectLineMatch) {
    return `${aspectLineMatch[1]}\n${directive}\n${aspectLineMatch[2].trim()}`
  }
  return `${base}\n${directive}`
}

/** 移除提示词中的【面部参考】锚定句 */
export function removeFaceReferenceDirective(originalPrompt: string): string {
  return originalPrompt
    .replace(FACE_REF_BLOCK_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// ── 「我的常用脸库」本地持久化 ──────────────────────────────────────────

export const CUSTOM_FACE_LIBRARY_KEY = 'jls_custom_face_library_v1'
export const MAX_CUSTOM_FACES = 36

export function loadCustomFaceLibrary(): CustomFacePreset[] {
  try {
    if (typeof window === 'undefined') return []
    const raw = window.localStorage.getItem(CUSTOM_FACE_LIBRARY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (item): item is CustomFacePreset =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              typeof item.imageUrl === 'string' &&
              item.imageUrl.trim().length > 0,
          ),
      )
      .slice(0, MAX_CUSTOM_FACES)
  } catch {
    return []
  }
}

export function saveCustomFaceLibrary(items: readonly CustomFacePreset[]): void {
  try {
    if (typeof window === 'undefined') return
    window.localStorage.setItem(
      CUSTOM_FACE_LIBRARY_KEY,
      JSON.stringify(items.slice(0, MAX_CUSTOM_FACES)),
    )
  } catch (err) {
    console.warn('[studio-face] 保存我的常用脸库失败（可能超出存储上限）：', err)
  }
}

export function addCustomFaceToLibrary(input: {
  name: string
  imageUrl: string
  style?: FacePresetStyle | 'custom'
}): CustomFacePreset[] {
  const existing = loadCustomFaceLibrary()
  const trimmedUrl = input.imageUrl.trim()
  if (!trimmedUrl) return existing
  const duplicate = existing.find((item) => item.imageUrl === trimmedUrl)
  if (duplicate) return existing
  const entry: CustomFacePreset = {
    id: `custom_face_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim().slice(0, 24) || '我的参考脸',
    style: input.style ?? 'custom',
    imageUrl: trimmedUrl,
    createdAt: Date.now(),
    builtin: false,
  }
  const next = [entry, ...existing].slice(0, MAX_CUSTOM_FACES)
  saveCustomFaceLibrary(next)
  return next
}

export function removeCustomFaceFromLibrary(id: string): CustomFacePreset[] {
  const next = loadCustomFaceLibrary().filter((item) => item.id !== id)
  saveCustomFaceLibrary(next)
  return next
}

/** 将用户本地选择的图片居中裁切缩放为 384×384 JPEG DataURL，兼顾清晰度与持久化轻量 */
export function fileToCompactFaceDataUrl(file: File, size = 384): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.toLowerCase().startsWith('image/')) {
      reject(new Error('请选择 PNG / JPG / WebP 图片文件'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取本地图片失败'))
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : ''
      if (!dataUrl) {
        reject(new Error('读取本地图片为空'))
        return
      }
      const img = new Image()
      img.onerror = () => resolve(dataUrl)
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = size
          canvas.height = size
          const ctx = canvas.getContext('2d')
          if (!ctx) {
            resolve(dataUrl)
            return
          }
          const side = Math.min(img.width, img.height)
          const sx = Math.max(0, Math.round((img.width - side) / 2))
          // 人像通常偏上方，垂直取偏上 30% 居中，避免切掉额头
          const sy = Math.max(0, Math.round((img.height - side) * 0.25))
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
          resolve(canvas.toDataURL('image/jpeg', 0.86))
        } catch {
          resolve(dataUrl)
        }
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  })
}

/** 将内置打包图片 URL 或 DataURL 转为 File，用于上传托管为可被图生图模型读取的本地参考图 */
export async function faceImageUrlToFile(imageUrl: string, filenameBase: string): Promise<File> {
  const response = await fetch(imageUrl)
  if (!response.ok) {
    throw new Error('读取参考脸图片失败，请重试')
  }
  const blob = await response.blob()
  const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg'
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg'
  const safeName = filenameBase.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) || 'face-ref'
  return new File([blob], `${safeName}.${ext}`, { type: mime })
}
