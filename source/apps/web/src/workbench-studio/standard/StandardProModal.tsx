import React from 'react'
import { Modal } from '@mantine/core'
import { IconCheck, IconCrown, IconDownload, IconVolume, IconVolumeOff } from '@tabler/icons-react'
import { FALLBACK_UPGRADE_CONFIG, fetchUpgradeConfig, type UpgradeConfig } from './upgradeConfig'
import './standardProModal.css'

type Props = {
  opened: boolean
  reason?: string
  onClose: () => void
}

export function StandardProModal({ opened, reason, onClose }: Props): JSX.Element {
  const [config, setConfig] = React.useState<UpgradeConfig>(FALLBACK_UPGRADE_CONFIG)
  const [loading, setLoading] = React.useState(false)
  const [muted, setMuted] = React.useState(true)
  const videoRef = React.useRef<HTMLVideoElement | null>(null)

  React.useEffect(() => {
    if (!opened) {
      setMuted(true)
      return
    }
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
  }, [opened])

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

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
          <IconCrown size={18} color="#a78bfa" />
          升级到镜流 Studio Pro
        </span>
      }
      centered
      size="860px"
    >
      <div className="jls-pro-modal">
        <div className="jls-pro-hero">
          <h3>{config.headline}</h3>
          <p>{typeof reason === 'string' && reason.trim() ? reason : config.subheadline}</p>
        </div>

        <div className="jls-pro-demo-stage">
          <div className="jls-pro-demo-bar">
            <span className="jls-pro-demo-label">
              <i className="jls-pro-demo-dot" />
              第 4 步 · AI 剪辑台「一键初剪」实机录屏（本地内置，免流量秒播）
            </span>
            <button type="button" className="jls-pro-sound-btn" onClick={toggleSound}>
              {muted ? <IconVolumeOff size={14} /> : <IconVolume size={14} />}
              <span>{muted ? '点击开启真实剪辑音效' : '已开启真实音效'}</span>
            </button>
          </div>
          <video
            ref={videoRef}
            className="jls-pro-demo-video"
            src="/pro-ai-edit-demo.mp4"
            autoPlay
            loop
            muted={muted}
            playsInline
            controls
          />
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
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
