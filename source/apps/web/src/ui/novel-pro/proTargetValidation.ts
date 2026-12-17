import { ProductionTargetSchema, type ProductionTarget } from '../../../../../packages/schemas/production-document'

export function proTargetProblem(target: ProductionTarget | null): string {
  if (!target?.model.trim()) return '请先选择视频目标模型。'
  if (!target.aspect.trim()) return '请选择视频画幅。'
  if (!Number.isInteger(target.maxDuration) || target.maxDuration < 1) return '请选择单段时长上限。'
  if (target.promptFormat === 'h3-ref2va' && !/^\d{3,4}p$/.test(target.resolution ?? '')) return '请选择 H3 视频分辨率。'
  if (!ProductionTargetSchema.safeParse(target).success) return '视频规格不完整，请重新选择模型、画幅和单段时长上限。'
  return ''
}
