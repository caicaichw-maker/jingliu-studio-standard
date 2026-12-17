import React from 'react'
import { buildNeuralMesh, projectNeuralPoint } from './neuralGeometry'
const mesh = buildNeuralMesh(8, 16)
const points = mesh.points.map(point => projectNeuralPoint(point, 0.7, 0.2))
const meshPath = (front: boolean): string => mesh.edges.filter(([a, b]) => (points[a].z + points[b].z > 0) === front).map(([a, b]) => `M${points[a].x * 37 + 50},${points[a].y * 37 + 50}L${points[b].x * 37 + 50},${points[b].y * 37 + 50}`).join('')
const frontPath = meshPath(true), backPath = meshPath(false)
export const NeuralOrb = React.memo(function NeuralOrb({ className = '', size = 100 }: { className?: string; size?: number }): JSX.Element {
  const id = React.useId().replace(/:/g, '')
  return <svg className={`ming-neural-orb ${className}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
    <defs className="ming-neural-orb__definitions"><radialGradient className="ming-neural-orb__gradient" id={id} cx="35%" cy="25%" r="75%"><stop className="ming-neural-orb__stop" offset="0" stopColor="#d9d5e2" stopOpacity=".25"/><stop className="ming-neural-orb__stop" offset=".48" stopColor="#96909f" stopOpacity=".08"/><stop className="ming-neural-orb__stop" offset="1" stopColor="#ada0bf" stopOpacity=".19"/></radialGradient></defs>
    <circle className="ming-neural-orb__membrane" cx="50" cy="50" r="39" fill={`url(#${id})`}/>
    <path className="ming-neural-orb__rear" d={backPath} fill="none" stroke="currentColor" strokeWidth=".35" opacity=".16"/>
    <path className="ming-neural-orb__front" d={frontPath} fill="none" stroke="currentColor" strokeWidth=".45" opacity=".5"/>
    {points.filter((point, index) => point.z > 0 && index % 9 === 0).map((point, index) => <circle className="ming-neural-orb__point" key={index} cx={point.x * 37 + 50} cy={point.y * 37 + 50} r={point.energy > 0.7 ? 1 : 0.6} fill="var(--tc-color-brand-text, #c2b0ed)"/>)}
  </svg>
})
