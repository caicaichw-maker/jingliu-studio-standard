import type { ProStoryboard } from '../../../../../packages/schemas/novel-pro'

export function proStoryboardText(value: ProStoryboard): string {
  return [value.content, '完整分镜提示词', ...value.shots.map((shot, index) => `第${index + 1}组：${shot.label}\n${shot.prompt}`)].filter(Boolean).join('\n\n')
}
