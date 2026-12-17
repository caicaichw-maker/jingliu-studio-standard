import React from 'react'
import {
  IconAlertTriangle,
  IconBolt,
  IconVideo,
  IconMovie,
  IconPalette,
  IconSparkles,
} from '@tabler/icons-react'

type MascotProps = { size?: number; className?: string }

export function NeonJellyPink({ size = 18, className }: MascotProps) {
  return <IconSparkles size={size} stroke={1.8} className={className} aria-hidden="true" />
}
export function NeonJellyViolet({ size = 18, className }: MascotProps) {
  return <IconPalette size={size} stroke={1.8} className={className} aria-hidden="true" />
}
export function NeonJellyCyan({ size = 18, className }: MascotProps) {
  return <IconVideo size={size} stroke={1.8} className={className} aria-hidden="true" />
}
export function NeonJellyLime({ size = 18, className }: MascotProps) {
  return <IconMovie size={size} stroke={1.8} className={className} aria-hidden="true" />
}
export function NeonJellyBolt({ size = 18, className }: MascotProps) {
  return <IconBolt size={size} stroke={1.8} className={className} aria-hidden="true" />
}
export function NeonJellyAlert({ size = 18, className }: MascotProps) {
  return <IconAlertTriangle size={size} stroke={1.8} className={className} aria-hidden="true" />
}
