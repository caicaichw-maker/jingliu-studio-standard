import React from 'react'
import { Modal } from '@mantine/core'
import { IconCheck, IconCrown, IconDownload, IconVolume, IconVolumeOff } from '@tabler/icons-react'
import { FALLBACK_UPGRADE_CONFIG, fetchUpgradeConfig, type UpgradeConfig } from './upgradeConfig'
import './standardProModal.css'

export type ProDemoKind = 'ai-edit' | 'concurrent'

type Props = {
  opened: boolean
  reason?: string
  showDemoVideo?: boolean
  demoKind?: ProDemoKind
  onClose: () => void
}

export function StandardProModal({ opened, reason, showDemoVideo = false, demoKind = 'ai-edit', onClose }: Props): JSX.Element {
  const [config, setConfig] = React.useState<UpgradeConfig>(FALLBACK_UPGRADE_CONFIG)
  const [loading, setLoading] = React.useState(false)
  const [muted, setMuted] = React.useState(true)
  const [viewMode, setViewMode] = React.useState<'demo' | 'pricing'>(showDemoVideo ? 'demo' : 'pricing')
  const [activeDemo, setActiveDemo] = React.useState<ProDemoKind>(demoKind)
  const videoRef = React.useRef<HTMLVideoElement | null>(null)

  React.useEffect(() => {
    if (!opened) {
      setMuted(true)
      return
    }
    setViewMode(showDemoVideo ? 'demo' : 'pricing')
    setActiveDemo(demoKind)
    let alive = true
    setLoading(true)
    void fetchUpgradeConfig().then(({ config: next }) => {
      if (alive) {
        setConfig(next)
        setLoading(false)
      }
    })
    return () => {
      alive = false
    }
  }, [opened, showDemoVideo, demoKind])

  const toggleSound = () => {
    const next = !muted
    setMuted(next)
    if (videoRef.current) {
      videoRef.current.muted = next
      if (!next) {
        videoRef.current.volume = 0.9
        void videoRef.current.play().catch(() => {})
      }
    }
  }

  const installerUrl = config.proInstallerUrl || 'https://api.miimtv.top/updates/jingliu-studio/windows/'

  const isConcurrentDemo = activeDemo === 'concurrent'
  const demoSrc = isConcurrentDemo ? '/pro-concurrent-demo.mp4' : '/pro-ai-edit-demo.mp4'

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
          <IconCrown size={18} color="#a78bfa" />
          {viewMode === 'demo'
            ? isConcurrentDemo
              ? '第 3 步 · 多账号并发引擎（镜流 Pro 实机演示）'
              : '第 4 步 · AI 自动剪辑台（镜流 Pro 实机演示）'
            : '升级到镜流 Studio Pro'}
        </span>
      }
      centered
      size={viewMode === 'demo' ? '880px' : 'xl'}
    >
      <div className="jls-pro-modal">
        {viewMode === 'demo' ? (
          <>
            <div className="jls-pro-demo-stage">
              <div className="jls-pro-demo-bar">
                <span className="jls-pro-demo-label">
                  <i className="jls-pro-demo-dot" />
                  {isConcurrentDemo
                    ? '多账号并发视频引擎 · 整集分镜同时排队并行出片（本地免流量秒播）'
                    : 'AI 自动剪辑台「一键初剪」实机原速录屏（本地内置 · 免流量秒播）'}
                </span>
                <button type="button" className="jls-pro-sound-btn" onClick={toggleSound}>
                  {muted ? <IconVolumeOff size={14} /> : <IconVolume size={14} />}
                  <span>{muted ? '点击开启音效' : '已开启音效'}</span>
                </button>
              </div>
              <video
                key={demoSrc}
                ref={videoRef}
                className="jls-pro-demo-video"
                src={demoSrc}
                autoPlay
                loop
                muted={muted}
                playsInline
                controls
              />
            </div>

            <div className="jls-pro-demo-footer">
              <div className="jls-pro-demo-footer-text">
                <strong>
                  {isConcurrentDemo
                    ? '整集几十个分镜一键并行出片，成本耗时直降 80%'
                    : '这就是第 4 步「AI 自动剪辑台」的真实工作方式'}
                </strong>
                <span>
                  {isConcurrentDemo
                    ? '自动排队并发生成、掉线自动补跑、成片直接回填分镜卡，彻底告别熬夜逐条苦等。'
                    : '7 镜 3D 自动铺轨、52 条字幕落位、红光裁首尾静音、均衡原声压配乐、一键新建剪映草稿——全部自动流完。'}
                </span>
              </div>
              <button
                type="button"
                className="jls-pro-download-btn"
                style={{ border: 0, cursor: 'pointer', flex: 'none' }}
                onClick={() => setViewMode('pricing')}
              >
                <IconCrown size={15} />
                <span>查看 Pro 价格与授权方案 →</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="jls-pro-hero">
              <h3>{config.headline}</h3>
              <p>{typeof reason === 'string' && reason.trim() ? reason : config.subheadline}</p>
            </div>

            <div className="jls-pro-features">
              {config.highlights.map((item, idx) => (
                <div key={item.title} className="jls-pro-feature" data-accent={String(idx % 4)}>
                  <strong>{item.title}</strong>
                  <span>{item.desc}</span>
                </div>
              ))}
            </div>

            {config.tiers.length > 0 && (
              <div className="jls-pro-tiers">
                {config.tiers.map((tier) => (
                  <div
                    key={tier.id}
                    className="jls-pro-tier"
                    data-tier={tier.id}
                    data-recommended={tier.recommended ? 'true' : undefined}
                  >
                    {tier.badge && <span className="jls-pro-tier-badge">{tier.badge}</span>}
                    <div className="jls-pro-tier-name">{tier.name}</div>
                    <div className="jls-pro-tier-price">
                      {tier.price}
                      {tier.originalPrice && <del>{tier.originalPrice}</del>}
                    </div>
                    <div className="jls-pro-tier-note">{tier.note}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="jls-pro-contact">
              {config.qrImageUrl && (
                <img className="jls-pro-qr" src={config.qrImageUrl} alt="获取 Pro 授权二维码" />
              )}
              <div className="jls-pro-contact-text">
                <strong>{loading ? '正在拉取最新 Pro 方案…' : config.wechatLabel}</strong>
                <p>{config.wechatTip}</p>
                <p style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--jls-ink)' }}>
                  <IconCheck size={14} color="#10b981" />
                  标准版与 Pro 共用本地工程文件，已做好的剧本、资产与分镜零损耗衔接。
                </p>
                <div className="jls-pro-contact-actions">
                  <a
                    className="jls-pro-download-btn"
                    href={installerUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <IconDownload size={14} />
                    <span>已有 16 位兑换码？点击下载 Pro 安装引导器</span>
                  </a>
                  <button
                    type="button"
                    className="jls-pro-sound-btn"
                    onClick={() => setViewMode('demo')}
                  >
                    <span>▶ 观看 AI 自动剪辑台实机演示</span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
