import { BridgeRequestError, isJsonObject, type AgentsChatRequest, type JsonObject } from './contracts.js';
import { readRemoteContext } from './mcp-gateway.js';

export type ContextRead = Readonly<{ name: string; args: JsonObject; input?: 'assetInputs'; media?: boolean; timeoutMs?: number }>;

/** Installed recipes declare factual reads. The model gets facts, never a tool loop. */
export async function collectSingleCallContext(request: AgentsChatRequest, reads: readonly ContextRead[], signal: AbortSignal): Promise<{ facts: JsonObject[]; media: JsonObject[] }> {
  const results: JsonObject[] = [];
  const media: JsonObject[] = [];
  for (const read of reads) {
    if (signal.aborted) throw signal.reason;
    if (request.allowedTools && !request.allowedTools.includes(read.name)) {
      throw new BridgeRequestError(`本次资料读取未获授权：${read.name}`, 'single_call_context_denied');
    }
    const args = read.input === 'assetInputs' ? { ...read.args, inputs: [...request.assetInputs] } : read.args;
    const result = await readRemoteContext(request.remoteTools, request.remoteToolCatalog, request.remoteToolConfig, read.name, args, signal, read.timeoutMs);
    if (read.media) {
      if (!isJsonObject(result.data) || !Array.isArray(result.data.mediaParts) || !result.data.mediaParts.length) throw new BridgeRequestError('媒体资料接口未返回实际媒体，未提交模型请求', 'single_call_media_missing');
      for (const part of result.data.mediaParts) {
        if (!isJsonObject(part) || !['text', 'image_url', 'input_audio'].includes(String(part.type))) throw new BridgeRequestError('媒体证据格式错误，未提交模型请求', 'single_call_media_invalid');
        media.push(part);
      }
      const { mediaParts: _parts, ...data } = result.data;
      results.push({ source: read.name, receivedAt: result.receivedAt, data });
    } else results.push({ source: read.name, ...result });
  }
  return { facts: results, media };
}

export function parseContextReads(value: unknown): ContextRead[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 4) throw new Error('Invalid bounded context reads');
  const names = new Set<string>();
  return value.map(read => {
    if (!isJsonObject(read) || typeof read.name !== 'string' || !read.name || !isJsonObject(read.args) || names.has(read.name)) throw new Error('Invalid context read');
    names.add(read.name);
    if (read.input !== undefined && read.input !== 'assetInputs' || read.media !== undefined && typeof read.media !== 'boolean' || read.timeoutMs !== undefined && (!Number.isInteger(read.timeoutMs) || Number(read.timeoutMs) < 1000 || Number(read.timeoutMs) > 150000)) throw new Error('Invalid context input/media bounds');
    return { name: read.name, args: read.args, ...(read.input === 'assetInputs' ? {input: 'assetInputs' as const} : {}), ...(typeof read.media === 'boolean' ? {media: read.media} : {}), ...(typeof read.timeoutMs === 'number' ? {timeoutMs: read.timeoutMs} : {}) };
  });
}
