import React from 'react'
import { orbitSummary, type OrbitTask } from './studioOrbitState'

export function OrbitHint({ tasks }: { tasks: OrbitTask[] }) {
  const summary = orbitSummary(tasks)
  return summary ? (
    <span className="jls-orbit-hint" role="status">
      <i aria-hidden="true" />
      {summary}
    </span>
  ) : null
}

export function StudioOrbit(_props: Record<string, unknown>) {
  return null
}
