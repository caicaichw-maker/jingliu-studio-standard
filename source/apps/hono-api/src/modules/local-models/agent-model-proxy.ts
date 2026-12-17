import type { AppContext } from '../../types';
import { AppError } from '../../middleware/error';
import { chatWithConnection, responsesWithConnection } from '../../../../../packages/local-models/src/connection.mjs';
import { localModelRegistry } from './local-models.service';
import {fetchLocalModel} from './model-fetch';
import { modelProxyTransport } from './model-proxy-transport';

export async function handleLocalAgentModel(
  c: AppContext,
  protocol: 'chat' | 'responses',
  auxiliary = false,
): Promise<Response> {
  const ownerId = c.get('userId');
  if (!ownerId) return c.json({ error: 'Unauthorized' }, 401);
  let body: Record<string, unknown>;
  try {
    const value: unknown = await c.req.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('object required');
    body = { ...value };
  } catch { return c.json({ error: '请求必须为 JSON 对象', code: 'model_request_invalid' }, 400); }
  if (auxiliary) {
    if (body.auxiliaryPurpose !== 'conversation_title' || body.stream === true || body.tools !== undefined || body.tool_choice !== undefined) {
      return c.json({ error: '辅助请求只允许不含工具的非流式标题生成', code: 'agents_auxiliary_request_invalid' }, 400);
    }
    delete body.auxiliaryPurpose;
  }
  const selected = await localModelRegistry(c).resolve(ownerId, typeof body.model === 'string' ? body.model : '');
  if (selected.protocol !== protocol) throw new AppError('所选连接的协议与请求不一致，请调整模型连接设置', { status: 400, code: 'model_protocol_mismatch' });
  const upstreamBody = { ...body, model: selected.model };
  const request = protocol === 'chat' ? chatWithConnection : responsesWithConnection;
  const transport = modelProxyTransport(c, fetchLocalModel);
  let response: Response;
  try {
    response = await request(selected, upstreamBody, transport.fetch, c.req.raw.signal);
  } catch (error: unknown) {
    c.header('X-Model-Proxy-Stage', transport.failureStage());
    throw error;
  }
  const headers = new Headers({
    'Content-Type': response.headers.get('Content-Type') || (body.stream === true ? 'text/event-stream' : 'application/json'),
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
  });
  const requestId = response.headers.get('x-request-id') ?? response.headers.get('request-id');
  if (requestId && /^[A-Za-z0-9_.:-]{1,160}$/.test(requestId)) headers.set('X-Request-Id', requestId);
  return new Response(response.body, {
    status: response.status,
    headers,
  });
}
