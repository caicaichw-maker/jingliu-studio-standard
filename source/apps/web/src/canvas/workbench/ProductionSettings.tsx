import React, { useEffect } from 'react'
import { useModelOptionsState, findModelOptionByIdentifier, getModelOptionRequestAlias } from '../../config/useModelOptions'
import { parseImageModelCatalogConfig, parseVideoModelCatalogConfig, constrainImageModelCatalogConfigByPricing, constrainVideoModelCatalogConfigByPricing } from '../../config/modelCatalogMeta'
import { reconcileImageModelSettings, buildImageBillingSpecKeyForOption, pickVideoDurationValue, pickVideoResolutionValue, pickVideoSizeValue } from '../nodes/taskNode/mediaModelControls'
import { buildVideoBillingSpecKey } from '../../utils/videoBillingSpec'
import { withDoubaoVideoModel, DOUBAO_VIDEO_MODEL,DOUBAO_CANVAS_VIDEO_MODEL } from '../../ui/doubao/doubaoVideoModel'
import { openDoubaoCanvasWorkbench } from '../../ui/doubao/openDoubaoCanvasWorkbench'
import { buildVideoDurationPatch, readVideoDurationSeconds } from '../../utils/videoDuration'
import { readString } from './productionModel'
import { pickImageSizeForAspect } from '../../config/generationPrefsSelection'

type Choice = { value: string; label: string }
function Field({ label, value, choices, disabled, onChange }: { label: string; value: string; choices: readonly Choice[]; disabled: boolean; onChange: (value: string) => void }): JSX.Element {
  return <label className="production-field"><span>{label}</span><select aria-label={label} value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
    {!choices.some(choice => choice.value === value) && <option value={value}>{value || '请选择'}</option>}
    {choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
  </select></label>
}

export function ProductionSettings({ data, video, disabled, patch, onError }: { data: Record<string, unknown>; video: boolean; disabled: boolean; patch: (value: Record<string, unknown>) => void; onError: (value: string) => void }): JSX.Element {
  const catalog = useModelOptionsState(video ? 'video' : 'image')
  const options = video ? withDoubaoVideoModel(catalog.options) : catalog.options
  const value = readString(data[video ? 'videoModel' : 'imageModel'])
  const selected = findModelOptionByIdentifier(options, value)
  const image = constrainImageModelCatalogConfigByPricing(parseImageModelCatalogConfig(selected?.meta), selected?.pricing)
  const movie = constrainVideoModelCatalogConfigByPricing(parseVideoModelCatalogConfig(selected?.meta), selected?.pricing)
  const automaticSize = !video && image ? pickImageSizeForAspect(image.imageSizeOptions, readString(data.aspect))?.value : undefined
  useEffect(() => {
    if (disabled || !automaticSize || automaticSize === data.imageSize) return
    const spec = buildImageBillingSpecKeyForOption({ modelOption: selected, aspect: readString(data.aspect), imageSize: automaticSize, imageResolution: readString(data.imageResolution), imageQuality: readString(data.imageQuality) })
    patch({ imageSize: automaticSize, specKey: spec ?? '', billingSpecKey: spec ?? '' })
  }, [disabled, automaticSize, data.imageSize, data.aspect, data.imageResolution, data.imageQuality, selected, patch])
  const changeModel = (model: string) => {
    const option = options.find(entry => entry.value === model)
    if (!option) return
    const modelAlias = getModelOptionRequestAlias(options, option.value)
    if (video) {
      const config = constrainVideoModelCatalogConfigByPricing(parseVideoModelCatalogConfig(option.meta), option.pricing)
      const duration = pickVideoDurationValue(config, readVideoDurationSeconds(data, 15))
      const resolution = pickVideoResolutionValue(config, readString(data.videoResolution)) ?? ''
      const size = pickVideoSizeValue(config, readString(data.videoSize), readString(data.aspect))
      const aspect = config?.sizeOptions.find(entry => entry.value === size)?.aspectRatio
      const spec = duration ? buildVideoBillingSpecKey(resolution, duration) : ''
      patch({ videoModel: model, videoModelVendor: option.vendor ?? null, modelAlias, modelKey: undefined, videoResolution: resolution, specKey: spec, billingSpecKey: spec, ...(duration ? buildVideoDurationPatch(duration) : {}), ...(size ? { videoSize: size } : {}), ...(aspect ? { aspect } : {}) }); return
    }
    const config = constrainImageModelCatalogConfigByPricing(parseImageModelCatalogConfig(option.meta), option.pricing)
    if (!config) { onError('该图片模型缺少参数目录，请在模型连接中完善后再选择'); return }
    const settings = reconcileImageModelSettings(config, { aspect: readString(data.aspect), imageSize: readString(data.imageSize), imageResolution: readString(data.imageResolution), imageQuality: readString(data.imageQuality) })
    const sizeForAspect = pickImageSizeForAspect(config.imageSizeOptions, settings.aspect)
    if (sizeForAspect) settings.imageSize = sizeForAspect.value
    const spec = buildImageBillingSpecKeyForOption({ modelOption: option, ...settings })
    patch({ imageModel: model, imageModelVendor: null, modelAlias, modelKey: undefined, ...settings, specKey: spec ?? '', billingSpecKey: spec ?? '' })
  }
  const imagePatch = (next: Record<string, unknown>) => {
    const merged = { ...data, ...next }
    const sizeForAspect = image ? pickImageSizeForAspect(image.imageSizeOptions, readString(merged.aspect)) : null
    if (sizeForAspect) { merged.imageSize = sizeForAspect.value; next = { ...next, imageSize: sizeForAspect.value } }
    const spec = buildImageBillingSpecKeyForOption({ modelOption: selected, aspect: readString(merged.aspect), imageSize: readString(merged.imageSize), imageResolution: readString(merged.imageResolution), imageQuality: readString(merged.imageQuality) })
    patch({ ...next, specKey: spec ?? '', billingSpecKey: spec ?? '' })
  }
  return <div className="production-settings">
    <Field label={video ? '视频模型' : '图片模型'} value={selected?.value ?? value} choices={options} disabled={disabled} onChange={changeModel}/>
    {catalog.error && <p role="alert" className="production-error">模型目录：{catalog.error.message}<button type="button" onClick={catalog.retry}>重试</button></p>}
    {catalog.loading && <small>正在读取模型目录…</small>}
    {video ? <>
      {movie?.durationOptions.length ? <Field label="时长" value={String(readVideoDurationSeconds(data, 15))} choices={movie.durationOptions.map(option => ({ value: String(option.value), label: option.label }))} disabled={disabled} onChange={duration => { const spec = buildVideoBillingSpecKey(data.videoResolution, Number(duration)); patch({ ...buildVideoDurationPatch(Number(duration)), specKey: spec, billingSpecKey: spec }) }}/>: null}
      {movie?.sizeOptions.length ? <Field label="画幅" value={readString(data.videoSize) || readString(data.aspect)} choices={movie.sizeOptions} disabled={disabled} onChange={size => { const option = movie.sizeOptions.find(entry => entry.value === size); patch({ videoSize: size, ...(option?.aspectRatio ? { aspect: option.aspectRatio } : {}) }) }}/> : null}
      {movie?.resolutionOptions.length ? <Field label="分辨率" value={readString(data.videoResolution)} choices={movie.resolutionOptions} disabled={disabled} onChange={videoResolution => { const spec = buildVideoBillingSpecKey(videoResolution, readVideoDurationSeconds(data, 15)); patch({ videoResolution, specKey: spec, billingSpecKey: spec }) }}/> : <div className="production-field"><span>分辨率</span><small>由平台决定</small></div>}
      {value === DOUBAO_VIDEO_MODEL && <small role="status">旧浏览器通道已停用，请选择豆包画布模型。</small>}
      {value===DOUBAO_CANVAS_VIDEO_MODEL&&<div className="production-field"><span>生成账号</span><small>自动分配已核验的独立画布账号</small><button type="button" disabled={disabled} onClick={()=>{void openDoubaoCanvasWorkbench().catch((error:unknown)=>onError(error instanceof Error?error.message:String(error)))}}>打开豆包画布工作台</button></div>}
    </> : <>
      {image?.aspectRatioOptions.length ? <Field label="画幅" value={readString(data.aspect)} choices={image.aspectRatioOptions} disabled={disabled} onChange={aspect => imagePatch({ aspect })}/> : null}
      {image?.resolutionOptions.length ? <Field label="分辨率" value={readString(data.imageResolution)} choices={image.resolutionOptions} disabled={disabled} onChange={imageResolution => imagePatch({ imageResolution, resolution: imageResolution })}/> : null}
      {image?.qualityOptions.length ? <Field label="画质" value={readString(data.imageQuality)} choices={image.qualityOptions} disabled={disabled} onChange={imageQuality => imagePatch({ imageQuality })}/> : null}
    </>}
  </div>
}

