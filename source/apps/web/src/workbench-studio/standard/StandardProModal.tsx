import React from 'react'
import { Modal } from '@mantine/core'
import { IconCheck, IconCrown } from '@tabler/icons-react'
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

  React.useEffect(() => {
    if (!opened) return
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

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
          <IconCrown size={18} color="#8b5cf6" />
          升级到镜流 Studio Pro
        </span>
      }
      centered
      size="xl"
    >
      <div className="jls-pro-modal">
        <div className="jls-pro-hero">
          <h3>{config.headline}</h3>
          <p>{typeof reason === 'string' && reason.trim() ? reason : config.subheadline}</p>
        </div>

        <div className="jls-pro-features">
          {config.highlights.map((item) => (
            <div key={item.title} className="jls-pro-feature">
              <strong>{item.title}</strong>
              <span>{item.desc}</span>
            </div>
          ))}
        </div>

        {config.tiers.length > 0 && (
          <div className="jls-pro-tiers">
            {config.tiers.map((tier) => (
              <div key={tier.id} className="jls-pro-tier" data-recommended={tier.recommended ? 'true' : undefined}>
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
              <IconCheck size={14} color="#22c55e" />
              标准版与 Pro 共用本地工程文件，已做好的剧本、资产与分镜零损耗衔接。
            </p>
          </div>
        </div>
      </div>
    </Modal>
  )
}
