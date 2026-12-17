import React from 'react'
import { Select } from '@mantine/core'
import { useModelOptionsState } from '../../config/useModelOptions'
import { parseVideoModelCatalogConfig, constrainVideoModelCatalogConfigByPricing } from '../../config/modelCatalogMeta'
import { withDoubaoVideoModel } from '../doubao/doubaoVideoModel'
import type { NovelTarget } from '../../../../../packages/schemas/novel-authoring'

export function NovelTargetFields({ value, onChange, dropdownZIndex = 10070 }: { value: NovelTarget | null; onChange: (target: NovelTarget | null) => void; dropdownZIndex?: number }): JSX.Element {
  const comboboxProps = { withinPortal: true, zIndex: dropdownZIndex }
  const catalog = useModelOptionsState('video'), options = withDoubaoVideoModel(catalog.options)
  const selected = options.find(option => option.value === value?.model)
  const config = selected ? constrainVideoModelCatalogConfigByPricing(parseVideoModelCatalogConfig(selected.meta), selected.pricing) : null
  const aspects = [...new Map((config?.sizeOptions.flatMap(option => option.aspectRatio ? [{ value: option.aspectRatio, label: option.aspectRatio }] : []) ?? []).map(option => [option.value, option])).values()]
  const durations = config?.durationOptions.map(option => ({ value: String(option.value), label: option.label })) ?? []
  const h3 = selected?.meta !== null && typeof selected?.meta === 'object' && 'provider' in selected.meta && selected.meta.provider === 'autodl'
  return <div className="ming-guide-novel-target">
    <Select className="ming-guide-novel-model" label="视频提示词目标模型" placeholder={catalog.loading ? '正在加载模型目录…' : '请选择目标模型'} data={options.map(option => ({ value: option.value, label: option.label }))} value={value?.model ?? null} onChange={model => { const option = options.find(option => option.value === model); onChange(option ? { model: option.value, label: option.label, aspect: '', maxDuration: 0, ...(option.meta !== null && typeof option.meta === 'object' && 'provider' in option.meta && option.meta.provider === 'autodl' ? { promptFormat: 'h3-ref2va' as const, resolution: '' } : {}) } : null) }} searchable comboboxProps={comboboxProps} nothingFoundMessage="没有匹配的模型"/>
    {selected && <div className="ming-guide-range"><Select className="ming-guide-novel-aspect" label="视频画幅" placeholder="选择画幅" data={aspects} value={value?.aspect || null} onChange={aspect => { if (value && aspect) onChange({ ...value, aspect }) }} comboboxProps={comboboxProps}/><Select className="ming-guide-novel-duration" label="单段时长上限" placeholder="选择上限" data={durations} value={value?.maxDuration ? String(value.maxDuration) : null} onChange={duration => { if (value && duration) onChange({ ...value, maxDuration: Number(duration) }) }} comboboxProps={comboboxProps}/></div>}
    {h3 && <Select className="ming-guide-novel-resolution" label="视频分辨率" placeholder="选择 H3 分辨率" data={config?.resolutionOptions.map(option => ({ value: option.value, label: option.label })) ?? []} value={value?.resolution || null} onChange={resolution => { if (value && resolution) onChange({ ...value, resolution }) }} comboboxProps={comboboxProps}/>}
    {h3 && <p className="ming-guide-note">分镜将直接生成 H3 英文执行稿，中文对白保留。参考图准备好后可直接生成，也可在节点重新适配。</p>}
    {(catalog.error || selected && (!aspects.length || !durations.length)) && <p className="ming-guide-note" role="alert">{catalog.error instanceof Error ? catalog.error.message : catalog.error || '该模型缺少画幅或时长目录，请先完善模型配置。'}</p>}
  </div>
}
