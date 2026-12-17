export type NeuralPoint = { x: number; y: number; z: number; energy: number }
export type NeuralMesh = { points: NeuralPoint[]; edges: readonly [number, number][] }
export const neuralMeshTopology = { rings: 18, columns: 40 } as const
export function buildNeuralMesh(rings = 15, columns = 30): NeuralMesh {
  const points: NeuralPoint[] = [], edges: [number, number][] = []
  for (let row = 0; row <= rings; row += 1) for (let column = 0; column < columns; column += 1) {
    const latitude = Math.PI * (row + 0.2) / (rings + 0.4)
    const longitude = Math.PI * 2 * (column + (row % 2) * 0.5) / columns
    const radius = 1 + Math.sin(longitude * 5 + latitude * 4) * 0.045
    points.push({ x: Math.sin(latitude) * Math.cos(longitude) * radius, y: Math.cos(latitude) * radius, z: Math.sin(latitude) * Math.sin(longitude) * radius, energy: (Math.sin(row * 21.17 + column * 9.13) + 1) / 2 })
    const index = row * columns + column
    edges.push([index, row * columns + (column + 1) % columns])
    if (row < rings) edges.push([index, index + columns], [index, (row + 1) * columns + (column + 1) % columns])
  }
  return { points, edges }
}
export function projectNeuralPoint(point: NeuralPoint, angle: number, tilt = 0.14): NeuralPoint {
  const x = point.x * Math.cos(angle) + point.z * Math.sin(angle), z = -point.x * Math.sin(angle) + point.z * Math.cos(angle)
  const y = point.y * Math.cos(tilt) - z * Math.sin(tilt), depth = point.y * Math.sin(tilt) + z * Math.cos(tilt)
  const perspective = 4 / (4 - depth)
  return { x: x * perspective, y: y * perspective, z: depth, energy: point.energy }
}
export const neuralDestinations = [
  { href: '/canvas', label: '我的项目', detail: '画布与制作工作台', key: 'projects', color: [191, 174, 222], x: 0.13, y: 0.34 },
  { href: '/novels', label: '小说创作室', detail: '从文字开始创作', key: 'novels', color: [164, 180, 216], x: 0.87, y: 0.34 },
  { href: '/styles', label: '风格库', detail: '保存你的视觉语言', key: 'styles', color: [156, 192, 190], x: 0.22, y: 0.77 },
  { href: '/prompts', label: '提示词', detail: '组合人物特征', key: 'prompts', color: [211, 212, 220], x: 0.78, y: 0.77 },
] as const

