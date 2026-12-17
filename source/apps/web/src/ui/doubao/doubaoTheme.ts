import type React from 'react'
import { tapCanvasDesignTokens as tokens } from '../../theme/tapCanvasTheme'

export const doubaoTheme: React.CSSProperties & Record<`--db-${string}`, string> = {
  '--db-surface': tokens.dark.surface,
  '--db-raised': tokens.dark.surfaceRaised,
  '--db-hover': tokens.dark.surfaceSubtle,
  '--db-border': tokens.dark.borderSubtle,
  '--db-selected': tokens.dark.borderStrong,
  '--db-text': tokens.dark.textPrimary,
  '--db-secondary': tokens.dark.textSecondary,
  '--db-focus': tokens.dark.accentBlue,
  '--db-success': tokens.dark.success,
  '--db-warning': tokens.dark.warning,
  '--db-danger': tokens.dark.danger,
  '--db-radius': tokens.radius.panel,
  '--db-field-radius': tokens.radius.field,
  '--db-shadow': tokens.shadow.panel,
}
