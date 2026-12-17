import type { DoubaoTransfer } from '../../../ui/doubao/doubaoApi'

/** Remove Electron's transport wrapper; retain the actual failure for diagnosis. */
export function workbenchError(failure: unknown, task?: Pick<DoubaoTransfer, 'title' | 'accountName'>): string {
 let message = failure instanceof Error ? failure.message : String(failure)
 message = message.replace(/^Error:\s*/, '').replace(/^Error invoking remote method '[^']+':\s*/, '').replace(/^Error:\s*/, '')
 if (/^(?:TypeError: )?Object has been destroyed$/.test(message)) return '豆包窗口连接已断开。请重新打开镜流，或点账号栏的「重连」。'
 const account = task?.accountName ? `原账号「${task.accountName}」` : '该任务的原账号'
 if (message === '账号登录状态尚未核验，未自动刷新或发送') {
  return `暂时无法查看${task?.title ? `「${task.title}」` : '原任务'}：${account}的登录状态尚未确认。请在左侧打开这个账号，确认豆包已登录，再到“账号设置”检测登录，完成后重试“查看原任务”。没有重新发送任务。`
 }
 if (message === '此账号已停用，请先启用') {
  return `${account}已停用。请在左侧开启这个账号，打开网页并确认登录，再重试“查看原任务”。没有重新发送任务。`
 }
 return message
}
