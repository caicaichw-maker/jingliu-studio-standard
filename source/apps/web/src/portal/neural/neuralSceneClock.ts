// Preserve the living mesh's phase when its canvas moves between portal routes.
let seconds = 0
export const readNeuralSceneTime = (): number => seconds
export const publishNeuralSceneTime = (value: number): void => { seconds = value }
