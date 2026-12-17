export const US_PER_SECOND = 1_000_000
export const MIN_TRIM_US = 500_000

export function composeUsedDuration(duration: number, trimStart: number, trimEnd: number): number {
  return Math.max(0, duration - trimStart - trimEnd)
}

export function clipTrimAt(duration: number, trimStart: number, trimEnd: number, sourceUs: number, side: 'start' | 'end'): number {
  return side === 'start'
    ? Math.max(0, Math.min(duration - trimEnd - MIN_TRIM_US, sourceUs))
    : Math.max(0, Math.min(duration - trimStart - MIN_TRIM_US, duration - sourceUs))
}

export function canSplitClip(start: number, end: number, at: number): boolean {
  return at > start + 100_000 && at < end - 100_000
}
