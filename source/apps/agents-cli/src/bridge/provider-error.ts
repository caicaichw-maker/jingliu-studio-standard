import { isJsonObject, type JsonObject } from './contracts.js';
import { compactProviderId } from './compact-response.js';

/** Recognize protocol errors; return fixed copy only, never echo upstream request text. */
export function safeProviderFailure(status: number, raw: string, requestId: unknown, proxyStage?: string | null): JsonObject {
  let detail = '';
  try {
    const body: unknown = JSON.parse(raw);
    const error = isJsonObject(body) && isJsonObject(body.error) ? body.error : body;
    if (isJsonObject(error)) detail = [error.code, error.type, error.message].filter(value => typeof value === 'string').join(' ');
  } catch { /* HTML/plain text stays private. */ }
  const quota = /insufficient[_ -]quota|quota[_ -]exceeded|余额不足|额度不足/i.test(detail);
  const messages: Record<number, string> = {
    400: '模型接口不支持本次参数，请核对所选模型和接口协议',
    401: '模型服务鉴权失败，请核对当前连接的Key',
    403: '模型服务拒绝访问，请核对模型权限或联系接口服务商',
    404: '模型或接口不存在，请核对模型ID与接口地址',
    429: '模型服务限制请求频率，请稍后手动发送',
    504: '模型服务等待超时，请先核对调用记录',
  };
  const timeout = status === 504 && proxyStage === 'awaiting_response_headers'
    ? '本地等待超时：尚未收到模型接口的响应头，正文收到0字；接口可能已计费，未自动重发，请核对服务商回传记录'
    : status === 504 && proxyStage === 'reading_response_body'
      ? '本地等待超时：已收到模型接口响应头，但未收完接口错误正文；未自动重发，请核对服务商回传记录'
      : null;
  const reason = timeout ?? (quota ? '接口服务商或其上游报告额度不足；本人余额正常时请联系服务商核对' : messages[status] ?? (status >= 500 ? '模型服务暂时异常，请联系接口服务商核对' : '模型接口未接受本次请求'));
  const id = compactProviderId(requestId);
  return { message: `${reason}（HTTP ${status}）${id ? '，调用编号：' + id : ''}`, providerStatus: status, ...(id ? { requestId: id } : {}) };
}
