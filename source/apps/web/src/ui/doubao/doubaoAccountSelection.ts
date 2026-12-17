export const DOUBAO_AUTO_ACCOUNT = '__auto__'

// 未指定账号的新项目默认自动分配；已明确指定的账号保持原选择。
export function effectiveDoubaoAccountSelection(selection: string | undefined): string {
  return selection || DOUBAO_AUTO_ACCOUNT
}

export type DoubaoAccountSelection = { autoAssign: true; accountId?: never } | { accountId: string; autoAssign?: false }

export function submissionAccount(selection: string): DoubaoAccountSelection {
  if (selection === DOUBAO_AUTO_ACCOUNT) return { autoAssign: true }
  if (!selection) throw new Error('请先选择自动分配或指定豆包账号')
  return { accountId: selection }
}
