import React from 'react'
import { Modal } from '@mantine/core'
import { msxSettingsSchema, type MsxSettings } from '../../../../packages/schemas/msx-storyboard'
import { NeonJellyPink } from './StudioMascots'

const LANGUAGE_PRESETS = ['普通话', '粤语', '英语', '日语'] as const

type StudioDirectorSettingsModalProps = {
  opened: boolean
  initial: MsxSettings
  initialStepMode: 'preview' | 'creation'
  onClose: () => void
  onSave: (settings: MsxSettings, stepMode: 'preview' | 'creation') => void
}

/**
 * 镜流风格「分镜导演参数」弹窗：
 * 画风与成片比例已独立拆分到步骤 ① 底部各自胶囊，这里只保留 5 项纯粹的分镜导演控制项，
 * 避免重复设置与视觉干扰；点保存仅更新参数，真正开始生成统一由外部粉色「开始创作」触发。
 */
export function StudioDirectorSettingsModal({
  opened,
  initial,
  initialStepMode,
  onClose,
  onSave,
}: StudioDirectorSettingsModalProps): JSX.Element {
  const [language, setLanguage] = React.useState(initial.language)
  const [timingMode, setTimingMode] = React.useState<MsxSettings['timing']['mode']>(initial.timing.mode)
  const [timingStart, setTimingStart] = React.useState<string>(
    initial.timing.mode === 'range'
      ? String(initial.timing.min)
      : initial.timing.mode === 'fixed'
        ? String(initial.timing.seconds)
        : '60',
  )
  const [timingEnd, setTimingEnd] = React.useState<string>(
    initial.timing.mode === 'range' ? String(initial.timing.max) : '90',
  )
  const [pace, setPace] = React.useState<MsxSettings['pace']>(initial.pace)
  const [segmentChoice, setSegmentChoice] = React.useState<'15' | '30' | 'none' | 'custom'>(
    initial.segmentLimit === null
      ? 'none'
      : initial.segmentLimit === 15
        ? '15'
        : initial.segmentLimit === 30
          ? '30'
          : 'custom',
  )
  const [customLimit, setCustomLimit] = React.useState<string>(
    initial.segmentLimit && initial.segmentLimit !== 15 && initial.segmentLimit !== 30
      ? String(initial.segmentLimit)
      : '10',
  )
  const [promptFormat, setPromptFormat] = React.useState<MsxSettings['promptFormat']>(initial.promptFormat)
  const [enablePreview, setEnablePreview] = React.useState(initialStepMode === 'preview')
  const [error, setError] = React.useState('')

  React.useEffect(() => {
    if (!opened) return
    setLanguage(initial.language)
    setTimingMode(initial.timing.mode)
    setTimingStart(
      initial.timing.mode === 'range'
        ? String(initial.timing.min)
        : initial.timing.mode === 'fixed'
          ? String(initial.timing.seconds)
          : '60',
    )
    setTimingEnd(initial.timing.mode === 'range' ? String(initial.timing.max) : '90')
    setPace(initial.pace)
    setSegmentChoice(
      initial.segmentLimit === null
        ? 'none'
        : initial.segmentLimit === 15
          ? '15'
          : initial.segmentLimit === 30
            ? '30'
            : 'custom',
    )
    setCustomLimit(
      initial.segmentLimit && initial.segmentLimit !== 15 && initial.segmentLimit !== 30
        ? String(initial.segmentLimit)
        : '10',
    )
    setPromptFormat(initial.promptFormat)
    setEnablePreview(initialStepMode === 'preview')
    setError('')
  }, [opened, initial, initialStepMode])

  const handleConfirm = () => {
    const timing: MsxSettings['timing'] =
      timingMode === 'fixed'
        ? { mode: 'fixed', seconds: Number(timingStart) }
        : timingMode === 'range'
          ? { mode: 'range', min: Number(timingStart), max: Number(timingEnd) }
          : { mode: 'natural' }

    const segmentLimit =
      segmentChoice === 'none'
        ? null
        : segmentChoice === 'custom'
          ? Math.round(Number(customLimit))
          : Number(segmentChoice)

    const parsed = msxSettingsSchema.safeParse({
      ...initial,
      language: language.trim() || '普通话',
      timing,
      pace,
      segmentLimit,
      promptFormat,
    })
    if (!parsed.success) {
      setError('请检查发声语言、全片时长（下限须 ≤ 上限）与单段上限（1~120 秒）。')
      return
    }
    setError('')
    onSave(parsed.data, enablePreview ? 'preview' : 'creation')
    onClose()
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      centered
      size={580}
      withCloseButton={false}
      padding={0}
      styles={{
        content: {
          background: 'var(--jls-surface)',
          color: 'var(--jls-ink)',
          border: '1px solid var(--jls-hair-strong)',
          borderRadius: 18,
          overflowY: 'auto',
        },
        body: { padding: 0 },
      }}
    >
      {/* 顶栏 */}
      <div
        style={{
          padding: '14px 18px',
          borderBottom: '1px solid var(--jls-hair)',
          background: 'var(--jls-rail)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <NeonJellyPink size={22} />
          <strong style={{ fontSize: 17 }}>分镜导演参数</strong>
        </div>
        <button
          type="button"
          className="jls-btn-ghost"
          style={{ padding: '4px 10px', fontSize: 12 }}
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      {/* 表单主体 */}
      <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 15 }}>
        {/* 1. 发声语言 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>成片发声语言</span>
            <span style={{ fontSize: 13, color: 'var(--jls-ink-3)' }}>填写其他语种即授权翻译发声词</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="jls-seg-group">
              {LANGUAGE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="jls-seg-btn"
                  data-active={language === preset}
                  onClick={() => setLanguage(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              maxLength={80}
              placeholder="或输入其他语种"
              style={{
                flex: 1,
                minWidth: 120,
                height: 32,
                borderRadius: 9,
                border: '1px solid var(--jls-hair)',
                background: 'var(--jls-inset)',
                color: 'var(--jls-ink)',
                padding: '0 10px',
                fontSize: 14,
              }}
            />
          </div>
        </div>

        {/* 2. 叙事节奏 & 3. 提示词写法（独立宽松排布，确保 Seedance 2.0/2.5 单行不折行） */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>叙事节奏</span>
            <div className="jls-seg-group">
              {[
                { value: 'compact', label: '紧凑' },
                { value: 'standard', label: '标准' },
                { value: 'relaxed', label: '舒缓' },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className="jls-seg-btn"
                  style={{ minWidth: 84 }}
                  data-active={pace === item.value}
                  onClick={() => setPace(item.value as MsxSettings['pace'])}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>视频提示词写法</span>
            <div className="jls-seg-group">
              {[
                { value: 'seedance-2.0', label: 'Seedance 2.0 · 镜序' },
                { value: 'seedance-2.5', label: 'Seedance 2.5 · 整数秒' },
                { value: 'general', label: '通用分镜提示词' },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className="jls-seg-btn"
                  data-active={promptFormat === item.value}
                  onClick={() => setPromptFormat(item.value as MsxSettings['promptFormat'])}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. 单段上限 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>每段视频上限</span>
            <span style={{ fontSize: 13, color: 'var(--jls-ink-3)' }}>实际开拍时长按剧情动态切分</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="jls-seg-group">
              {[
                { value: '15', label: '最长 15 秒（推荐）' },
                { value: '30', label: '最长 30 秒' },
                { value: 'none', label: '不分段' },
                { value: 'custom', label: '自定义' },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className="jls-seg-btn"
                  data-active={segmentChoice === item.value}
                  onClick={() => setSegmentChoice(item.value as typeof segmentChoice)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {segmentChoice === 'custom' && (
              <input
                type="number"
                min={1}
                max={120}
                value={customLimit}
                onChange={(e) => setCustomLimit(e.target.value)}
                style={{
                  width: 84,
                  height: 32,
                  borderRadius: 9,
                  border: '1px solid var(--jls-hair)',
                  background: 'var(--jls-inset)',
                  color: 'var(--jls-ink)',
                  padding: '0 8px',
                  fontSize: 14,
                }}
              />
            )}
          </div>
        </div>

        {/* 5. 全片总时长 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>全片总时长控制</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="jls-seg-group">
              {[
                { value: 'natural', label: '按剧情自然定时' },
                { value: 'fixed', label: '固定总时长' },
                { value: 'range', label: '时长范围' },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className="jls-seg-btn"
                  data-active={timingMode === item.value}
                  onClick={() => setTimingMode(item.value as MsxSettings['timing']['mode'])}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {timingMode !== 'natural' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="number"
                  min={1}
                  max={18000}
                  value={timingStart}
                  onChange={(e) => setTimingStart(e.target.value)}
                  placeholder={timingMode === 'fixed' ? '总秒数' : '最短秒'}
                  style={{
                    width: 78,
                    height: 32,
                    borderRadius: 9,
                    border: '1px solid var(--jls-hair)',
                    background: 'var(--jls-inset)',
                    color: 'var(--jls-ink)',
                    padding: '0 8px',
                    fontSize: 14,
                  }}
                />
                {timingMode === 'range' && (
                  <>
                    <span style={{ fontSize: 14, color: 'var(--jls-ink-3)' }}>~</span>
                    <input
                      type="number"
                      min={1}
                      max={18000}
                      value={timingEnd}
                      onChange={(e) => setTimingEnd(e.target.value)}
                      placeholder="最长秒"
                      style={{
                        width: 78,
                        height: 32,
                        borderRadius: 9,
                        border: '1px solid var(--jls-hair)',
                        background: 'var(--jls-inset)',
                        color: 'var(--jls-ink)',
                        padding: '0 8px',
                        fontSize: 14,
                      }}
                    />
                  </>
                )}
                <span style={{ fontSize: 14, color: 'var(--jls-ink-3)' }}>秒</span>
              </div>
            )}
          </div>
        </div>

        {/* 可选高级开关：是否先出 4 列时间总览 */}
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '10px 12px',
            borderRadius: 11,
            background: 'var(--jls-inset)',
            border: '1px solid var(--jls-hair)',
            cursor: 'pointer',
          }}
        >
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>先生成「四列时间总览表」再出完整 JSON</div>
            <div style={{ fontSize: 13, color: 'var(--jls-ink-3)', marginTop: 2 }}>
              开启后可先核对每镜时长，再生成完整资产与分镜。
            </div>
          </div>
          <input
            type="checkbox"
            checked={enablePreview}
            onChange={(e) => setEnablePreview(e.target.checked)}
            style={{ width: 16, height: 16, accentColor: 'var(--jls-accent)', cursor: 'pointer' }}
          />
        </label>

        {error && (
          <div
            role="alert"
            style={{
              padding: '8px 12px',
              borderRadius: 9,
              background: 'var(--jls-fail-bg)',
              color: 'var(--jls-fail)',
              fontSize: 14,
            }}
          >
            {error}
          </div>
        )}
      </div>

      {/* 底部操作条 */}
      <div
        style={{
          padding: '12px 18px',
          borderTop: '1px solid var(--jls-hair)',
          background: 'var(--jls-rail)',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 8,
        }}
      >
        <button type="button" className="jls-btn-ghost" onClick={onClose}>
          取消
        </button>
        <button type="button" className="jls-btn-primary" onClick={handleConfirm}>
          保存参数
        </button>
      </div>
    </Modal>
  )
}
