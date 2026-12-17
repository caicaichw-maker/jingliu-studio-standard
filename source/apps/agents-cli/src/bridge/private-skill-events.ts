import type { ServerResponse } from 'node:http';
import { BridgeRequestError, isJsonObject, type JsonObject } from './contracts.js';

export async function writePrivateEvent(response: ServerResponse, event: string, data: JsonObject) {
  if (response.destroyed || response.writableEnded) return;
  if (!response.headersSent) response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  if (!response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) {
    await new Promise<void>(resolve=>{const finish=()=>{response.off('drain',finish);response.off('close',finish);resolve()};response.once('drain',finish);response.once('close',finish);});
  }
}

export async function readPrivateEvents(response: Response, onText?: (delta: string) => Promise<void>): Promise<string> {
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const code = isJsonObject(body) && typeof body.error === 'string' ? body.error : 'private_skill_failed';
    throw privateEventError(code, body, response.status);
  }
  if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) throw new BridgeRequestError('技能返回协议不正确，请更新软件或服务', 'private_skill_protocol_failed', 502);
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = '', completed: string | null = null;
  try {
    for (;;) {
      const item = await reader.read();
      buffer += decoder.decode(item.value, { stream: !item.done }).replace(/\r\n/g, '\n');
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        const event = frame.split('\n').find(line => line.startsWith('event:'))?.slice(6).trim();
        const json = frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
        if (!json) continue;
        const data: unknown = JSON.parse(json);
        if (!isJsonObject(data)) throw new Error('Invalid private event');
        if (event === 'content' && typeof data.delta === 'string' && onText) await onText(data.delta);
        if (event === 'complete' && typeof data.text === 'string') completed = data.text;
        if (event === 'error') throw privateEventError(typeof data.error === 'string' ? data.error : 'private_skill_failed', data, 502);
      }
      if (item.done) break;
      if (buffer.length > 4_000_000) throw new Error('Private event exceeds size limit');
    }
  } finally { reader.releaseLock(); }
  if (completed === null) throw new BridgeRequestError('连接已中断，已收到的正文保留', 'private_skill_transport_failed', 502);
  return completed;
}

function privateEventError(code: string, payload: unknown, status: number) {
  const messages: Record<string, string> = {
    unauthorized: '授权无效或已撤销', author_busy: '当前请求较多，请稍后手动发送',
    output_withheld: '本次结果未通过指令保护检查',
    compact_skill_output_invalid: '结果已收到，部分格式需编辑；原文已保留',
    model_request_timeout: '模型等待超时，请先核对接口记录',
  };
  const detail = isJsonObject(payload) && typeof payload.message === 'string' ? payload.message.slice(0, 300) : '';
  return new BridgeRequestError(detail || messages[code] || '模型服务未完成请求，请核对调用记录', code, status);
}
