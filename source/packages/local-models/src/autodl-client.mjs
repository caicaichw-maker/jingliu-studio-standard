import { ModelConnectionError } from './connection.mjs';

// Transport only. Workflow fields, legal specs and result item decoding belong
// to the selected workflow's codec, not to an inferred H3 preset.
const API_ROOT = 'https://autodl.art/api/v1/comfyui/comfyui_workflow';
// The general API documents SUCCESS; workflow detail examples also document completed.
const STATUSES = Object.freeze({ QUEUED: 'queued', RUNNING: 'running', SUCCESS: 'succeeded', completed: 'succeeded', FAILED: 'failed' });
export const AUTODL_CAPABILITIES = Object.freeze({ cancel: false, idempotency: false });

export class AutoDLClientError extends ModelConnectionError {
  constructor(message, { code, status = 502, submissionUncertain = false, requestId, workflowId, taskId, response } = {}) {
    super(message, status, code || 'autodl_protocol_error');
    this.name = 'AutoDLClientError';
    this.submissionUncertain = submissionUncertain;
    this.details = { requestId, workflowId, taskId, response };
  }
}

function connection(input) {
  const token = typeof input?.token === 'string' ? input.token.trim() : '';
  if (!token || /[\r\n]/.test(token)) throw new ModelConnectionError('请填写 AutoDL ComfyUI Token', 400, 'autodl_token_missing');
  const timeoutMs = input.timeoutMs ?? 300_000;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 3_600_000) throw new ModelConnectionError('AutoDL 请求时限应为 1000 至 3600000 毫秒');
  return { token, timeoutMs };
}

function identity(value, label) {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim() || value.length > 512 || /[\u0000-\u001f\u007f]/.test(value) || value === '.' || value === '..') {
    throw new ModelConnectionError(`请明确填写${label}`, 400, 'autodl_identity_invalid');
  }
  return value;
}

function jsonValue(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)) return;
  if (typeof value !== 'object' || seen.has(value)) throw new ModelConnectionError('AutoDL 工作流参数必须为完整 JSON，不接受缺失值、循环引用或非有限数字');
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) throw new ModelConnectionError('AutoDL 工作流参数必须使用普通 JSON 对象');
  seen.add(value);
  for (const item of Array.isArray(value) ? value : Object.values(value)) jsonValue(item, seen);
  seen.delete(value);
}

function isRecord(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function redact(value, token) {
  if (typeof value === 'string') return value.split(token).join('[已隐藏]');
  if (Array.isArray(value)) return value.map(item => redact(item, token));
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key.split(token).join('[已隐藏]'), redact(item, token)]));
  return value;
}

async function request(input, operation, context, suffix, body, fetchImpl, signal) {
  const config = connection(input);
  const diagnostic = { ...context };
  const fail = (message, code, uncertain, status = 502, response) => new AutoDLClientError(message, {
    ...diagnostic, code, status, submissionUncertain: uncertain, ...(response === undefined ? {} : { response: redact(response, config.token) }),
  });
  const submitting = operation === 'submit';
  const combinedSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(config.timeoutMs)]) : AbortSignal.timeout(config.timeoutMs);
  let response;
  try {
    response = await fetchImpl(`${API_ROOT}/${suffix}`, {
      method: submitting ? 'POST' : 'GET', redirect: 'error', signal: combinedSignal,
      headers: { Authorization: config.token, ...(submitting ? { 'Content-Type': 'application/json' } : {}) },
      ...(submitting ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw fail(submitting ? 'AutoDL 提交结果不确定，请核对服务商任务记录；未自动重发' : 'AutoDL 任务查询未完成，请使用原任务 ID 重试查询', submitting ? 'autodl_submission_uncertain' : 'autodl_query_unavailable', submitting);
  }
  if (!response.ok) {
    const uncertain = submitting && (response.status >= 500 || response.status === 408);
    let failure;
    try {
      const text = redact(await response.text(), config.token).slice(0, 4096);
      try { failure = JSON.parse(text); }
      catch { failure = { body: text }; }
    } catch { failure = { bodyReadError: '未能读取供应商错误正文' }; }
    const providerMessage = isRecord(failure)
      ? (isRecord(failure.error) ? failure.error.message : failure.msg ?? failure.message)
      : undefined;
    const reason = providerMessage === 'This token does not have permission to access ComfyUI APIs'
      ? '当前令牌没有 ComfyUI API 权限，请在 AutoDL 令牌管理中创建分组为 ComfyUI 的令牌，并更新 H3 连接密钥'
      : typeof providerMessage === 'string' ? providerMessage.slice(0, 500) : '';
    throw fail(`AutoDL ${submitting ? '提交' : '查询'}返回 HTTP ${response.status}${reason ? `：${reason}` : ''}${uncertain ? '，提交结果不确定，请核对服务商记录；未自动重发' : ''}`, uncertain ? 'autodl_submission_uncertain' : 'autodl_http_error', uncertain, response.status, failure);
  }
  let raw;
  try { raw = await response.json(); }
  catch { throw fail('AutoDL 返回了无效 JSON，请核对原任务记录', submitting ? 'autodl_submission_uncertain' : 'autodl_protocol_error', submitting); }
  if (!isRecord(raw) || typeof raw.code !== 'string') throw fail('AutoDL 响应缺少业务状态码', submitting ? 'autodl_submission_uncertain' : 'autodl_protocol_error', submitting, 502, raw);
  if (raw.code !== 'Success') throw fail('AutoDL 返回业务错误，请查看脱敏响应详情', 'autodl_business_error', false, 502, raw);
  const data = raw.data;
  if (!isRecord(data) || typeof data.task_id !== 'string' || !data.task_id.trim()) throw fail('AutoDL 未返回有效任务 ID；请核对服务商记录，未自动重发', submitting ? 'autodl_submission_uncertain' : 'autodl_protocol_error', submitting, 502, raw);
  const taskId = data.task_id;
  diagnostic.taskId = taskId;
  if (!submitting && taskId !== context.taskId) throw fail('AutoDL 查询返回的任务 ID 与原回执不一致', 'autodl_task_mismatch', false, 502, raw);
  const status = typeof data.status === 'string' && Object.hasOwn(STATUSES, data.status) ? STATUSES[data.status] : null;
  if (!status) throw fail('AutoDL 返回了未支持的任务状态，请保留原任务 ID 核对', 'autodl_status_invalid', false, 502, raw);
  if (data.results !== undefined && !Array.isArray(data.results) || status === 'succeeded' && !Array.isArray(data.results)) throw fail('AutoDL 产出列表格式无效，请保留原任务 ID 核对', 'autodl_results_invalid', false, 502, raw);
  return { taskId, status, results: redact(data.results ?? [], config.token), raw: redact(raw, config.token) };
}

/** Submits exactly once; requestId is local diagnostic identity, not an invented upstream idempotency key. */
export async function submitAutoDLWorkflow(input, submission, fetchImpl = fetch, signal) {
  const workflowId = identity(submission?.workflowId, 'AutoDL 工作流 ID');
  const requestId = identity(submission.requestId, '本地请求 ID');
  if (!isRecord(submission.body)) throw new ModelConnectionError('请提供所选工作流的 JSON 请求参数');
  jsonValue(submission.body);
  return request(input, 'submit', { workflowId, requestId }, encodeURIComponent(workflowId), submission.body, fetchImpl, signal);
}

/** Polling never creates a task or changes the original provider identity. */
export async function queryAutoDLWorkflow(input, taskId, fetchImpl = fetch, signal) {
  identity(taskId, 'AutoDL 原任务 ID');
  return request(input, 'query', { taskId }, `result/${encodeURIComponent(taskId)}`, undefined, fetchImpl, signal);
}
