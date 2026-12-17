import { neuralDestinations } from './neuralGeometry'

export type NeuralSceneVariant = 'home' | 'directory'
export type NeuralSceneMetrics = {
  cx: number; cy: number; r: number; jellySize: number
  destinations: { x: number; y: number }[]
}

export const directoryDestinations = neuralDestinations

export function measureNeuralScene(width: number, height: number, variant: NeuralSceneVariant = 'home'): NeuralSceneMetrics {
  if (variant === 'directory') {
    const compact = width > height * 1.8
    return compact
      ? { cx: width * .045, cy: height * .42, r: Math.min(width * .1, height * .28, 48), jellySize: 15,
          destinations: [.23, .44, .65, .86].map(x => ({ x: width * x, y: height * .32 })) }
      : { cx: width * .09, cy: height * .5, r: Math.min(width * .44, height * .2, 116), jellySize: 23,
          destinations: [.15, .37, .60, .82].map(y => ({ x: width * .70, y: height * y })) }
  }
  const cy = height * .46, r = Math.min(width * .18, height * .24, 240)
  const jellySize = Math.max(20, Math.min(width * .055, height * .075, 51))
  return {
    cx: width * .5, cy, r, jellySize,
    destinations: neuralDestinations.map(destination => ({ x: width * destination.x, y: height * destination.y })),
  }
}
