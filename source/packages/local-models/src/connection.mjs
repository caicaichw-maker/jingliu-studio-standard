/**
 * User-owned API connections. This package has no accounts, quota, pricing,
 * gateway administration, implicit model selection, or automatic retry.
 *
 * @typedef {{provider:'openai-compatible'|'deepseek'|'autodl',baseUrl?:string,apiKey:string,model:string,timeoutMs?:number}} ModelConnectionInput
 * @typedef {{provider:'openai-compatible'|'deepseek'|'autodl',baseUrl:string,apiKey:string,model:string,timeoutMs:number}} ModelConnection
 * @typedef {Omit<ModelConnectionInput,'model'>} ModelEndpointInput
 */

export class ModelConnectionError extends Error {
  /** @param {string} message @param {number} status @param {string} code */
  constructor(message, status = 400, code = 'model_configuration_invalid') {
    super(message);
    this.name = 'ModelConnectionError';
    this.status = status;
    this.code = code;
  }
}

/** @param {ModelEndpointInput} input Connection fields shared by catalog reads and model execution. */
export function normalizeEndpointConnection(input) {
  if (!input || !['openai-compatible', 'deepseek', 'autodl'].includes(input.provider)) {
    throw new ModelConnectionError('请选择中转 API 或 DeepSeek 官方 API');
  }
  const raw = String(input.baseUrl || (input.provider === 'deepseek' ? 'https://api.deepseek.com' : input.provider === 'autodl' ? 'https://autodl.art/api/v1' : '')).trim();
  let url;
  try { url = new URL(raw); } catch { throw new ModelConnectionError('请填写有效的 API 地址'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new ModelConnectionError('API 地址不能包含密钥、账号密码、查询参数或锚点');
  }
  url.pathname = url.pathname.replace(/\/+$/, '').replace(/\/(?:chat\/completions|responses|models|images\/(?:generations|edits)|audio\/speech|videos)$/, '');
  if (input.provider === 'deepseek' && (url.protocol !== 'https:' || url.hostname !== 'api.deepseek.com' || url.port || !['', '/', '/v1'].includes(url.pathname))) {
    throw new ModelConnectionError('DeepSeek 官方 API 使用 https://api.deepseek.com；中转地址请选择中转 API');
  }
  if (input.provider === 'autodl' && url.toString().replace(/\/$/, '') !== 'https://autodl.art/api/v1') throw new ModelConnectionError('AutoDL ComfyUI 使用 https://autodl.art/api/v1');
  const rawKey = String(input.apiKey || '').trim();
  const apiKey = input.provider === 'autodl' ? rawKey : rawKey.replace(/^Bearer\s+/i, '');
  if (!apiKey) throw new ModelConnectionError('请填写自己的 API Key', 400, 'model_key_missing');
  const timeoutMs = input.timeoutMs === undefined ? 300_000 : input.timeoutMs;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 3_600_000) {
    throw new ModelConnectionError('请求时限应为 1000 至 3600000 毫秒');
  }
  return { provider: input.provider, baseUrl: url.toString().replace(/\/$/, ''), apiKey, timeoutMs };
}

/** @param {ModelConnectionInput} input @returns {ModelConnection} */
export function normalizeConnection(input) {
  const endpoint = normalizeEndpointConnection(input);
  const model = String(input.model || '').trim();
  if (!model) throw new ModelConnectionError('请填写或选择模型 ID', 400, 'model_id_missing');
  return { ...endpoint, model };
}

/** @param {ModelConnectionInput} input */
export function publicConnection(input) {
  const connection = normalizeConnection(input);
  return { provider: connection.provider, baseUrl: connection.baseUrl, model: connection.model, timeoutMs: connection.timeoutMs, hasKey: true };
}

/** @param {Required<ModelEndpointInput>} connection @param {string} endpoint @param {RequestInit} options @param {typeof fetch} fetchImpl */
async function request(connection, endpoint, options, fetchImpl) {
  if (connection.provider === 'autodl') throw new ModelConnectionError('AutoDL 只能通过已配置的 ComfyUI 工作流协议调用', 400, 'media_protocol_mismatch');
  const timeout = AbortSignal.timeout(connection.timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${connection.apiKey}`);
  try {
    const response = await fetchImpl(`${connection.baseUrl}/${endpoint}`, { ...options, headers, signal, redirect: 'error' });
    if (!response.ok) {
      const detail = (await response.text()).split(connection.apiKey).join('[已隐藏]').slice(0, 1200);
      throw new ModelConnectionError(`模型接口返回 ${response.status}：${detail}`, response.status, 'model_upstream_error');
    }
    return response;
  } catch (error) {
    if (timeout.aborted) throw new ModelConnectionError(`模型接口等待超过 ${connection.timeoutMs / 1000} 秒，软件已停止等待。接口可能仍在处理或已计费，请先核对接口记录，再手动重试；可在模型连接设置中提高等待时限。`, 504, 'model_request_timeout');
    if (options.signal?.aborted) throw new ModelConnectionError('本次模型请求的等待已取消，未自动重发；请先核对接口记录。', 499, 'model_request_cancelled');
    if (error instanceof ModelConnectionError) throw error;
    throw new ModelConnectionError('模型接口连接中断，未收到完整结果，未自动重发；请先核对接口记录。', 502, 'model_request_transport_failed');
  }
}

/** @param {ModelConnectionInput} input @param {string} endpoint @param {RequestInit} options @param {typeof fetch} fetchImpl */
export async function requestModelEndpoint(input, endpoint, options, fetchImpl = fetch) {
  if (!endpoint || endpoint.startsWith('/') || endpoint.includes('..') || endpoint.includes('://')) throw new ModelConnectionError('模型端点不合法');
  return request(normalizeConnection(input), endpoint, options, fetchImpl);
}

/** @param {ModelEndpointInput} input @param {typeof fetch} fetchImpl @param {AbortSignal} [signal] */
export async function listConnectionModels(input, fetchImpl = fetch, signal) {
  const connection = normalizeEndpointConnection(input);
  if (connection.provider === 'autodl') throw new ModelConnectionError('AutoDL 使用明确工作流 ID，不提供 OpenAI 模型列表', 400, 'autodl_catalog_unsupported');
  const response = await request(connection, 'models', { method: 'GET', signal }, fetchImpl);
  const value = await response.json();
  if (!value || !Array.isArray(value.data) || value.data.some(item => !item || typeof item.id !== 'string' || !item.id.trim())) {
    throw new ModelConnectionError('模型列表返回格式不符合接口协议，请手动填写模型 ID', 502, 'model_catalog_invalid');
  }
  return [...new Set(value.data.map(item => item.id))];
}

/** @param {ModelConnectionInput} input @param {Record<string, unknown>} body @param {typeof fetch} fetchImpl @param {AbortSignal} [signal] */
export async function chatWithConnection(input, body, fetchImpl = fetch, signal) {
  const connection = normalizeConnection(input);
  if (!Array.isArray(body.messages) || body.messages.length === 0) throw new ModelConnectionError('对话消息不能为空');
  if (body.model !== undefined && body.model !== connection.model) {
    throw new ModelConnectionError('请求模型与所选连接不一致，已停止发送', 400, 'model_selection_mismatch');
  }
  return request(connection, 'chat/completions', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, model: connection.model }),
  }, fetchImpl);
}

/** @param {ModelConnectionInput} input @param {Record<string, unknown>} body @param {typeof fetch} fetchImpl @param {AbortSignal} [signal] */
export async function responsesWithConnection(input, body, fetchImpl = fetch, signal) {
  const connection = normalizeConnection(input);
  if (connection.provider === 'deepseek') throw new ModelConnectionError('DeepSeek 官方连接请选择 Chat Completions 协议');
  if (body.input === undefined) throw new ModelConnectionError('Responses 请求缺少 input');
  if (body.model !== undefined && body.model !== connection.model) {
    throw new ModelConnectionError('请求模型与所选连接不一致，已停止发送', 400, 'model_selection_mismatch');
  }
  return request(connection, 'responses', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, model: connection.model }),
  }, fetchImpl);
}
