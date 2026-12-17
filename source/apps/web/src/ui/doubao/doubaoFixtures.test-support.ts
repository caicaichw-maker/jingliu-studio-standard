import type { DoubaoAccount, DoubaoStatus, DoubaoTransfer } from './doubaoApi'

export const makeAccount = (id = 'a'): DoubaoAccount => ({
  id, name: `测试账号${id}`, status: 'ready', online: true, loginState: 'logged-in',
  enabled: true, usedToday: 1, dailyLimit: 4, reserved: 1, remaining: 2,
})
export const makeTransfer = (id = 't', projectId = 'project-a', phase = 'queued'): DoubaoTransfer => ({
  id, title: `测试任务${id}`, phase, accountId: 'a',
  target: { projectId, episodeId: 'flow-a', shotId: `shot-${id}` },
})
export const makeStatus = (): DoubaoStatus => ({ accounts: [makeAccount('a'), makeAccount('b')], transfers: [] })
