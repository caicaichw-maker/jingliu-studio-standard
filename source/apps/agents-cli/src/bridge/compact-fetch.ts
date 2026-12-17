import { Agent } from 'undici';

// The local API owns the user-configured deadline (up to 60 minutes).
// Native fetch's independent 300-second header/body limit must not win first.
const dispatcher = new Agent({ headersTimeout: 3_610_000, bodyTimeout: 3_610_000 });
export const fetchCompactProvider: typeof fetch = (input, init) =>
  fetch(input, { ...init, dispatcher } as RequestInit & { dispatcher: Agent });

export function transportFailureCode(error: unknown): string {
  if (!(error instanceof Error)) return 'transport_error';
  const cause: unknown = error.cause;
  const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : null;
  // Store only known transport codes, never provider URLs, keys, or raw messages.
  return typeof code === 'string' && /^(UND_ERR_[A-Z_]+|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND)$/.test(code)
    ? code : error.name === 'AbortError' || error.name === 'TimeoutError' ? error.name : 'transport_error';
}
