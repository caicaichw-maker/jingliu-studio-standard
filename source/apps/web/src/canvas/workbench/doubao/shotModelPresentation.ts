import type { ModelOption } from '../../../config/models'
import { findModelOptionByIdentifier } from '../../../config/useModelOptions'
import { doubaoCanvasVideoModelOption, isDoubaoDesktopModel } from '../../../ui/doubao/doubaoVideoModel'
import type { DoubaoTransfer } from '../../../ui/doubao/doubaoApi'
import type { WorkbenchItem } from '../workbenchModel'
import { getTaskNodeModelDisplayLabel } from '../../nodes/taskNode/mediaModelControls'
import { activeShotTask } from './shotTaskState'

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}
const text = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

/** Current model execution owns the card; previous Doubao receipts remain in history. */
export function shotModelPresentation(
  item: WorkbenchItem,
  data: Record<string, unknown> | undefined,
  receipts: readonly DoubaoTransfer[],
  models: readonly ModelOption[],
) {
  const [latest, ...past] = receipts
  const model = text(data?.videoModel)
  const externalModel = Boolean(model) && !isDoubaoDesktopModel(model)
  const externalRun = externalModel && item.busy
  const receipt = externalRun || externalModel && latest && !activeShotTask(latest) ? undefined : latest
  const history = receipt ? past : receipts
  const label = (value: string) => {
    const option = isDoubaoDesktopModel(value)
      ? doubaoCanvasVideoModelOption
      : findModelOptionByIdentifier(models, value)
    return option ? getTaskNodeModelDisplayLabel(option) : value
  }
  let modelNotice = ''
  if (receipt) modelNotice = `生成模型：${label(doubaoCanvasVideoModelOption.value)}`
  else if (externalRun) modelNotice = item.status === 'queued'
    ? `本镜已提交 ${label(model)} 生成；生成期间暂不可重复选择。`
    : `正在使用 ${label(model)} 生成；生成期间暂不可重复选择。`
  else if (item.hasResult) {
    const results: unknown[] = Array.isArray(data?.videoResults) ? data.videoResults : []
    const index = data?.videoPrimaryIndex
    const primary = typeof index === 'number' ? record(results[index]) : undefined
    const result = primary?.url === item.videoUrl ? primary : results.map(record).find(entry => entry?.url === item.videoUrl)
    const resultModel = text(result?.model)
    const title = text(result?.title)
    // A later model selection cannot relabel an existing video as made by that model.
    if (resultModel) modelNotice = `${label(resultModel)} 已生成`
    else if (title) modelNotice = `已生成：${title}`
  } else if (model) modelNotice = `当前模型：${label(model)}`
  return { receipt, history, modelNotice }
}
