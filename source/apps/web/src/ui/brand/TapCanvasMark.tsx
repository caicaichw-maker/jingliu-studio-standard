import React from 'react'
import { STUDIO_BRAND } from '../../config/studioBrand'
import './neuralMark.css'

type TapCanvasMarkProps = {
  className: string
  size: number
  alt?: string
}

type TapCanvasWordmarkProps = {
  className: string
  markClassName: string
  nameClassName: string
  markSize: number
}

export function TapCanvasMark({ className, size, alt = STUDIO_BRAND.name }: TapCanvasMarkProps): JSX.Element {
  return (
    <img
      className={`tc-neural-mark ${className}`}
      src={STUDIO_BRAND.markUrl}
      alt={alt}
      width={size}
      height={size}
      draggable={false}
    />
  )
}

export function StudioBrandName({ className, showTv = true }: { className: string; showTv?: boolean }): JSX.Element {
  const roundedM = 'M0 38c0-12 9-20 22-20 7 0 12 3 15 7 4-4 9-7 16-7 12 0 21 8 21 20v26q0 3-3 3H63q-3 0-3-3V40c0-5-3-8-8-8s-8 4-8 9v23q0 3-3 3h-8q-3 0-3-3V41c0-5-3-9-8-9s-8 3-8 8v24q0 3-3 3H3q-3 0-3-3Z'
  return (
    <svg className={`tc-studio-brand-name ${className}`} width={showTv ? '4.746em' : '3.015em'} height="1em"
      viewBox={showTv ? '0 0 318 67' : '0 0 202 67'} role="img" aria-label={showTv ? STUDIO_BRAND.name : STUDIO_BRAND.assistantName}>
      <g className="tc-studio-brand-name__miim">
        <path d={roundedM} />
        <circle cx="89" cy="8" r="8" />
        <rect x="82" y="20" width="14" height="47" rx="3" />
        <circle cx="112" cy="8" r="8" />
        <rect x="105" y="20" width="14" height="47" rx="3" />
        <path d={roundedM} transform="translate(128)" />
      </g>
      {showTv && <path className="tc-studio-brand-name__tv" d="M207 5h44q3 0 3 3v7q0 3-3 3h-14v46q0 3-3 3h-10q-3 0-3-3V18h-14q-3 0-3-3V8q0-3 3-3Zm52 0h11q2 0 3 3l14 41 15-41q1-3 4-3h9q4 0 2 4l-23 55q-1 3-4 3h-9q-3 0-4-3L256 9q-2-4 3-4Z" />}
    </svg>
  )
}

export function TapCanvasWordmark({
  className,
  markClassName,
  nameClassName,
  markSize,
}: TapCanvasWordmarkProps): JSX.Element {
  return (
    <span className={className}>
      <TapCanvasMark className={markClassName} size={markSize} alt="" />
      <StudioBrandName className={nameClassName} />
    </span>
  )
}
