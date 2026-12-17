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
    { title: '④ AI 剪辑台', desc: '智能初剪、本地离线语音识别与台词校对、口播避让、重复动作检测与四轨剪映草稿导出。' },
    { title: '云端创作技能库', desc: '云端热更新剧本与分镜工作流技能，无需重装客户端。' },
    { title: '多账号并发视频引擎', desc: '面向高频量产的多账号排队生成与批量恢复能力。' },
    { title: '全链路智能伴随动效', desc: '覆盖全流程的动态进度反馈与语音提醒体验。' },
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
