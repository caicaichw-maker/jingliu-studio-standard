export type ProTier = {
  id: string
  name: string
  price: string
  originalPrice?: string
  badge?: string
  note: string
  recommended?: boolean
}

export type UpgradeConfig = {
  headline: string
  subheadline: string
  wechatLabel: string
  wechatTip: string
  qrImageUrl?: string
  proInstallerUrl?: string
  tiers: ProTier[]
  highlights: { title: string; desc: string }[]
}

export const FALLBACK_UPGRADE_CONFIG: UpgradeConfig = {
  headline: '升级镜流 Studio Pro · 小白零基础，也能一键出片',
  subheadline: '一个人跑出 5 人剪辑团队的产能 · 标准版免费开源，联网后自动拉取最新 Pro 方案。',
  wechatLabel: '正在连接服务获取最新开通方式',
  wechatTip: '如当前处于离线环境，请检查网络连接后重新打开本窗口查看最新 Pro 权益与获取方式。',
  proInstallerUrl: 'https://api.miimtv.top/updates/jingliu-studio/windows/',
  tiers: [],
  highlights: [
    { title: '④ AI 自动剪辑台 · 一键出成片', desc: '自动裁静音、对字幕、压配乐，20 秒直接吐出四轨剪映草稿。' },
    { title: '10 套爆款短剧 / 带货技能', desc: '小说转剧、极速漫剧、高转化带货与爆款复刻，拿来就能出片。' },
    { title: '多账号并发引擎 · 降本提速 80%', desc: '几十个分镜一键并行出片，掉线自动补跑，彻底告别熬夜盯屏。' },
    { title: '专属「活水母」伴随 + 语音播报', desc: '全流程灵动水母陪伴与原创语音提醒，成片不满意一键回源返工。' },
  ],
}

export const REMOTE_UPGRADE_URL = 'https://api.miimtv.top/standard/upgrade.json'

export async function fetchUpgradeConfig(): Promise<{ config: UpgradeConfig; live: boolean }> {
  try {
    const res = await fetch(REMOTE_UPGRADE_URL, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (!res.ok) return { config: FALLBACK_UPGRADE_CONFIG, live: false }
    const data = (await res.json()) as Partial<UpgradeConfig>
    if (!Array.isArray(data.tiers) || data.tiers.length === 0) {
      return { config: FALLBACK_UPGRADE_CONFIG, live: false }
    }
    return {
      live: true,
      config: {
        ...FALLBACK_UPGRADE_CONFIG,
        ...data,
        tiers: data.tiers,
        highlights: Array.isArray(data.highlights) && data.highlights.length > 0 ? data.highlights : FALLBACK_UPGRADE_CONFIG.highlights,
      },
    }
  } catch {
    return { config: FALLBACK_UPGRADE_CONFIG, live: false }
  }
}
