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
  headline: '镜流 Studio Pro',
  subheadline: '标准版可继续免费使用。联网后自动拉取最新 Pro 功能说明、价格与开通方式。',
  wechatLabel: '正在连接服务获取最新开通方式',
  wechatTip: '如当前处于离线环境，请检查网络连接后重新打开本窗口查看最新 Pro 权益与获取方式。',
  proInstallerUrl: 'https://api.miimtv.top/updates/jingliu-studio/windows/',
  tiers: [],
  highlights: [
    { title: '④ 全自动 AI 剪辑台 · 一键出成片', desc: '自动剔除重复动作与废镜、本机离线精准校对字幕、口播配乐自动避让，直接导出带字幕 MP4 与四轨剪映草稿。' },
    { title: '10 套爆款短剧 / 带货私有创作技能', desc: '长小说直转分集剧本、极速漫剧、高转化带货分镜与爆款两步复刻，云端热更直接用。' },
    { title: '多账号并发视频引擎 · 成本耗时直降 80%', desc: '独立隔离多账号自动排队并行出片、掉线自动补跑，彻底告别熬夜逐条复制等待。' },
    { title: '全链路「活水母」伴随 + 原创语音播报', desc: '动态水母实时反馈进度，专属原创合成语音播报完工与异常，成片问题一键跳回原分镜返工。' },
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
