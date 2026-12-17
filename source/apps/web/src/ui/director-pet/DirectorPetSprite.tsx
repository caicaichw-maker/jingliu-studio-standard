import React from 'react'
import { NeuralJellyfish } from './NeuralJellyfish'
import type { DirectorPetAnimationState } from './directorPetAnimation'

type DirectorPetSpriteProps = {
  state: DirectorPetAnimationState
  reducedMotion: boolean
  mirrored?: boolean
  atNode?: boolean
  working?: boolean
  paused?: boolean
  preloadStates?: readonly DirectorPetAnimationState[]
}

export function DirectorPetSprite({state, reducedMotion, mirrored = false, paused = false, atNode = false, working = false}: DirectorPetSpriteProps): JSX.Element {
  return <div className={`director-pet-sprite director-pet-sprite--${state}${mirrored ? ' director-pet-sprite--mirrored' : ''}`}
    data-animation-state={state} data-animation-paused={reducedMotion || paused ? 'true' : 'false'}>
    <NeuralJellyfish pose={atNode ? 'node-edge' : state === 'peek' ? 'perching' : 'floating'} paused={reducedMotion || paused} working={working || state === 'working'} />
  </div>
}
