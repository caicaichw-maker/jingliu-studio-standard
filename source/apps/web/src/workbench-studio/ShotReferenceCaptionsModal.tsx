import React from 'react'
import { Modal } from '@mantine/core'
import { IconCheck, IconPhoto, IconRotateClockwise } from '@tabler/icons-react'
import { useRFStore } from '../canvas/store'
import { useUIStore } from '../ui/uiStore'
import { persistCodexCanvasBeforeDispatch } from '../ui/chat/codex/codexCanvasPersistence'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import {
  readReferenceImageDescriptions,
  type ReferenceImageDescriptions,
} from '../canvas/nodes/taskNode/referenceImageDescriptions'
import {
  formatDoubaoReferenceLegendPreview,
  resolveShotReferenceEntries,
  type ShotReferenceCaptionItem,
} from './studioDoubaoPromptUtils'

type DraftEntry = ShotReferenceCaptionItem & {
  syncToAsset: boolean
}

export function ShotReferenceCaptionsModal({
  shotId,
  shotTitle,
  focusKey,
  scope,
  onClose,
  onNotify,
}: {
  shotId: string | null
  shotTitle?: string
  focusKey?: string | null
  scope: CreativeGuideScope | null
  onClose: () => void
  onNotify?: (message: string, tone?: 'info' | 'success' | 'warn') => void
}): JSX.Element | null {
  const nodes = useRFStore((s) => s.nodes)
  const edges = useRFStore((s) => s.edges)
  const [entries, setEntries] = React.useState<DraftEntry[]>([])
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (!shotId) return
    const resolved = resolveShotReferenceEntries(shotId, nodes, edges)
    setEntries(resolved.map((item) => ({ ...item, syncToAsset: false })))
    // 仅在弹窗打开或切换目标分镜时初始化草稿，避免编辑过程中被重绘覆盖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shotId])

  const previewText = React.useMemo(
    () => formatDoubaoReferenceLegendPreview(entries),
    [entries],
  )

  const updateEntry = (index: number, patch: Partial<DraftEntry>) => {
    setEntries((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  const handleResetOne = (index: number) => {
    setEntries((prev) =>
      prev.map((item, i) =>
        i === index
          ? {
              ...item,
              name: item.defaultName,
              usage: item.defaultUsage,
              customized: false,
              syncToAsset: false,
            }
          : item,
      ),
    )
  }

  const handleSave = async () => {
    if (!shotId || saving) return
    setSaving(true)
    try {
      const assetUpdates = new Map<string, { name: string; usage: string }>()
      for (const item of entries) {
        if (item.syncToAsset && item.assetNodeId) {
          assetUpdates.set(item.assetNodeId, {
            name: item.name.trim() || item.defaultName,
            usage: item.usage.trim(),
          })
        }
      }

      useRFStore.setState((state) => ({
        nodes: state.nodes.map((node) => {
          // 1. 若用户勾选了「同步改全集原资产」，同步更新源头资产节点的 label 与 stateVersion
          const assetPatch = assetUpdates.get(node.id)
          if (assetPatch) {
            const d = (node.data as Record<string, unknown>) ?? {}
            return {
              ...node,
              data: {
                ...d,
                label: assetPatch.name,
                ...(typeof d.replicaAssetSubject === 'string'
                  ? { replicaAssetSubject: assetPatch.name }
                  : {}),
                ...(typeof d.replicaReferenceDescription === 'string'
                  ? { replicaReferenceDescription: assetPatch.usage }
                  : { stateVersion: assetPatch.usage }),
              },
            }
          }

          // 2. 更新当前分镜节点的 referenceImageDescriptions
          if (node.id !== shotId) return node
          const d = (node.data as Record<string, unknown>) ?? {}
          const nextDescs: ReferenceImageDescriptions = {
            ...readReferenceImageDescriptions(d.referenceImageDescriptions),
          }
          for (const item of entries) {
            const cleanName = item.name.trim()
            const cleanUsage = item.usage.trim()
            const sameAsDefault =
              !item.syncToAsset &&
              cleanName === item.defaultName &&
              cleanUsage === item.defaultUsage
            if (sameAsDefault || item.syncToAsset) {
              // 若已同步改了源头资产或恢复了默认值，清理单镜覆写让其直接继承最新源头资产
              delete nextDescs[item.key]
              if (item.url) delete nextDescs[item.url]
            } else {
              nextDescs[item.key] = {
                name: cleanName || item.defaultName,
                usage: cleanUsage,
                inheritUsage: false,
              }
            }
          }
          return {
            ...node,
            data: {
              ...d,
              referenceImageDescriptions: nextDescs,
            },
          }
        }),
      }))

      useUIStore.setState({ isDirty: true })
      if (scope) {
        await persistCodexCanvasBeforeDispatch({
          flowId: scope.chapterId ? null : scope.flowId,
          chapterId: scope.chapterId ?? null,
        }).catch(() => undefined)
      }

      const syncedTip = assetUpdates.size > 0 ? `（并同步更新了 ${assetUpdates.size} 项全集原资产名称）` : ''
      onNotify?.(`已更新发送给豆包的参考图名称与用途${syncedTip}`, 'success')
      onClose()
    } catch (cause: unknown) {
      onNotify?.(cause instanceof Error ? cause.message : '保存参考图名称与用途失败', 'warn')
    } finally {
      setSaving(false)
    }
  }

  if (!shotId) return null

  return (
    <Modal
      opened={true}
      onClose={onClose}
      size="lg"
      centered
      withCloseButton={false}
      zIndex={340}
      styles={{
        content: {
          background: 'var(--jls-panel)',
          border: '1px solid var(--jls-hair-strong)',
          borderRadius: 16,
          color: 'var(--jls-ink)',
        },
        body: { padding: 20 },
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* 顶栏 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IconPhoto size={18} style={{ color: 'var(--jls-accent)' }} />
            <div>
              <div style={{ fontSize: 'var(--jls-fs-lg, 15px)', fontWeight: 700 }}>
                编辑发送给豆包的参考图名称与用途{shotTitle ? ` · ${shotTitle}` : ''}
              </div>
              <div style={{ fontSize: 'var(--jls-fs-xs, 12px)', color: 'var(--jls-ink-3)' }}>
                修改图片名称或用途后，可实时预览发送内容。
              </div>
            </div>
          </div>
          <button type="button" className="jls-btn-ghost" onClick={onClose} disabled={saving}>
            关闭
          </button>
        </div>

        {/* 实时预览：发送给豆包的真实开头文案 */}
        <div
          style={{
            borderRadius: 10,
            border: '1px solid var(--jls-hair-strong)',
            background: 'var(--jls-inset)',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--jls-fs-xs, 11.5px)', color: 'var(--jls-ink-3)' }}>
            <span>实时预览 · 实际发送给豆包的开头对应关系</span>
            <span>共 {entries.length} 张图</span>
          </div>
          <pre
            style={{
              margin: 0,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontFamily: 'inherit',
              fontSize: 'var(--jls-fs-sm, 12.5px)',
              lineHeight: 1.6,
              color: 'var(--jls-ink-2)',
              maxHeight: 132,
              overflowY: 'auto',
            }}
          >
            {previewText}
          </pre>
        </div>

        {/* 逐张编辑区 */}
        <div className="jls-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 340, overflowY: 'auto', paddingRight: 2 }}>
          {entries.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--jls-ink-3)', fontSize: 'var(--jls-fs-sm)' }}>
              本镜暂未绑定参考图
            </div>
          ) : (
            entries.map((entry, idx) => {
              const isFocused = Boolean(focusKey && (entry.key === focusKey || entry.url === focusKey))
              return (
                <div
                  key={`${entry.key}-${idx}`}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '88px minmax(0, 1fr)',
                    gap: 12,
                    padding: 10,
                    borderRadius: 10,
                    border: `1px solid ${isFocused ? 'var(--jls-accent)' : 'var(--jls-hair-strong)'}`,
                    background: 'var(--jls-card)',
                    alignItems: 'start',
                  }}
                >
                  {/* 缩略图 */}
                  <div
                    style={{
                      position: 'relative',
                      width: 88,
                      aspectRatio: '16 / 10',
                      borderRadius: 7,
                      overflow: 'hidden',
                      background: 'var(--jls-media-mat)',
                      border: '1px solid var(--jls-hair)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {entry.url ? (
                      <img
                        src={entry.url}
                        alt={entry.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    ) : (
                      <span style={{ fontSize: 11, color: 'var(--jls-ink-3)' }}>待出图</span>
                    )}
                    <span
                      style={{
                        position: 'absolute',
                        top: 4,
                        left: 4,
                        padding: '1px 5px',
                        borderRadius: 4,
                        background: 'color-mix(in srgb, black 82%, transparent)',
                        color: 'var(--jls-on-accent)',
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    >
                      图片{idx + 1}
                    </span>
                  </div>

                  {/* 名称与用途输入 */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7, minWidth: 0 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr', gap: 8 }}>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <span style={{ fontSize: 11, color: 'var(--jls-ink-3)', fontWeight: 600 }}>
                          图片{idx + 1} 名称
                        </span>
                        <input
                          type="text"
                          className="jls-input"
                          value={entry.name}
                          onChange={(e) => updateEntry(idx, { name: e.currentTarget.value })}
                          placeholder="输入发给豆包的名称"
                          style={{ height: 30, padding: '0 8px', fontSize: 'var(--jls-fs-sm, 12.5px)' }}
                        />
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <span style={{ fontSize: 11, color: 'var(--jls-ink-3)', fontWeight: 600 }}>
                          用途说明（留空则不发送用途）
                        </span>
                        <input
                          type="text"
                          className="jls-input"
                          value={entry.usage}
                          onChange={(e) => updateEntry(idx, { usage: e.currentTarget.value })}
                          placeholder="例如：角色外观与服装参考（留空则不发）"
                          style={{ height: 30, padding: '0 8px', fontSize: 'var(--jls-fs-sm, 12.5px)' }}
                        />
                      </label>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      {entry.assetNodeId ? (
                        <label
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: 11.5,
                            color: 'var(--jls-ink-2)',
                            cursor: 'pointer',
                          }}
                          title="勾选后直接修改源头资产卡片名称，本集所有用到这张图的分镜会一起生效"
                        >
                          <input
                            type="checkbox"
                            checked={entry.syncToAsset}
                            onChange={(e) => updateEntry(idx, { syncToAsset: e.currentTarget.checked })}
                          />
                          <span>同步改全集原资产名称（一次脱敏所有分镜）</span>
                        </label>
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--jls-ink-3)' }}>仅对当前分镜生效</span>
                      )}

                      <button
                        type="button"
                        className="jls-btn-ghost"
                        style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                        onClick={() => handleResetOne(idx)}
                      >
                        <IconRotateClockwise size={12} />
                        <span>恢复默认</span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* 底部保存栏 */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            paddingTop: 10,
            borderTop: '1px solid var(--jls-hair)',
          }}
        >
          <button type="button" className="jls-btn-ghost" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button
            type="button"
            className="jls-btn-primary"
            disabled={saving || entries.length === 0}
            onClick={() => void handleSave()}
          >
            <IconCheck size={14} />
            <span>{saving ? '保存中…' : '保存修改'}</span>
          </button>
        </div>
      </div>
    </Modal>
  )
}
