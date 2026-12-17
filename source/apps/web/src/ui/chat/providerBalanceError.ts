/** Match provider protocol codes; a generic HTTP 402 alone is not a balance diagnosis. */
export function isProviderBalanceError(detail: string): boolean {
  const start = detail.indexOf('{'), end = detail.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed: unknown = JSON.parse(detail.slice(start, end + 1));
      if (parsed !== null && typeof parsed === 'object' && 'error' in parsed) {
        const error = parsed.error;
        if (error !== null && typeof error === 'object') {
          const code = 'code' in error ? error.code : null, type = 'type' in error ? error.type : null;
          if (code === 'insufficient_balance' || code === 'insufficient_balance_error' || type === 'insufficient_balance_error') return true;
        }
      }
    } catch { /* A non-JSON error remains visible as its original message. */ }
  }
  return detail === 'insufficient_balance' || detail === 'insufficient_balance_error'
    || detail.split('\n').some(line => line === 'code=insufficient_balance' || line === 'code=insufficient_balance_error')
    || (/\b402\b/u.test(detail) && detail.toLowerCase().includes('insufficient balance'));
}
export const PROVIDER_BALANCE_NOTICE = '当前模型接口提示余额不足，本次任务已停止。充值后可重新发送，或点击当前步骤的开始按钮继续。已保存的内容会保留，软件不会自动重试。';
