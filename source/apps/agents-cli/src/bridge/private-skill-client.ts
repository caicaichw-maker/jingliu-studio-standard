import { ModelRegistry } from '../../../../packages/local-models/src/registry.mjs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fetchCompactProvider } from './compact-fetch.js';
import { BridgeRequestError, isJsonObject, type AgentsChatRequest } from './contracts.js';
import { collectSingleCallContext } from './single-call-context.js';
import { privateProStages, resolvePrivateSkill } from './private-skill-contract.js';
import { readPrivateEvents } from './private-skill-events.js';

type DeviceClient = { headersFor: (url: URL, method: string) => Promise<Record<string, string>> };
type ProtectedRuntime = { loadClient(layout: { root: string; data: string; resources: string }): { client: DeviceClient } };
const clients = new Map<string, DeviceClient>();

function endpoint(value: string) {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/'
    || (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1'))) {
    throw new Error('Private author requires HTTPS or a local SSH tunnel');
  }
  return url.origin;
}

function userMessage(code: string) {
  switch (code) {
    case 'output_withheld': return '云端结果含私有指令片段，本次已拦截。';
    case 'author_busy': return '云端技能正在处理其他请求。';
    case 'unauthorized': return 'miimTV 云端授权无效或已撤销。';
    case 'compact_skill_provider_failed': return '黑马 API 拒绝了本次请求，请核对自己的 Key、余额和所选模型。';
    case 'compact_skill_output_invalid': return '黑马 API 返回了正文，但制作 JSON 未通过校验。';
    case 'model_request_timeout': return '黑马 API 等待超时，请先核对供应商的调用记录。';
    default: return '云端技能无法完成本次请求，请检查云端配置和调用记录。';
  }
}

export function privateSkillOptions(environment: NodeJS.ProcessEnv) {
  const baseUrl = environment.MING_PRIVATE_SKILL_URL;
  const token = environment.MING_PRIVATE_SKILL_TOKEN;
  const licenseFile = environment.MING_PRIVATE_SKILL_LICENSE_FILE;
  const runtime = environment.MING_PROTECTED_RUNTIME;
  const root = environment.MING_PROTECTED_ROOT;
  const resources = environment.MING_PROTECTED_RESOURCES;
  const provider = environment.MING_PRIVATE_SKILL_MODEL_URL;
  if (!baseUrl && !token && !provider && !licenseFile && !runtime) return null;
  if (!baseUrl || (!token && !licenseFile && !runtime) || !provider || (runtime && (!root || !resources))) {
    throw new BridgeRequestError('私有技能云端配置不完整', 'private_skill_config_invalid', 503);
  }
  let deviceClient: DeviceClient | undefined;
  if (runtime && root && resources) {
    const identity = JSON.stringify([runtime, root, resources]);
    deviceClient = clients.get(identity);
    if (!deviceClient) {
      const loader = createRequire(import.meta.url)(runtime) as ProtectedRuntime;
      deviceClient = loader.loadClient({ root, data: path.join(root, 'data'), resources }).client;
      clients.set(identity, deviceClient);
    }
  }
  const registry = new ModelRegistry({
    filePath: environment.FRAMEFLOW_MODEL_STORE_PATH ?? '',
    encryptionKey: environment.FRAMEFLOW_MODEL_STORE_KEY ?? '',
  });
  return {
    baseUrl: endpoint(baseUrl),
    route: deviceClient ? '/v2/skills/run' : '/v1/skills/run',
    authorization: async (url: URL): Promise<Record<string, string>> => deviceClient ? deviceClient.headersFor(url, 'POST') : licenseFile
      ? { 'X-Ming-License': (await readFile(licenseFile)).toString('base64url') }
      : { Authorization: 'Bearer ' + token },
    provider: provider.replace(/\/+$/, ''),
    resolveModel: (owner: string, key: string) => registry.resolve(owner, key),
  };
}

export async function callPrivateProStage(input: { skillKey: string; model: string; facts: Record<string, unknown>;
  reasoningEffort?: string; maxOutputTokens?: number }, owner: string, environment: NodeJS.ProcessEnv, signal: AbortSignal) {
  const options = privateSkillOptions(environment);
  if (!options || !privateProStages.has(input.skillKey) || !owner) {
    throw new BridgeRequestError('当前步骤需要已授权的云端技能及当前用户身份', 'private_skill_scope_invalid', 503);
  }
  const selected = await selectedPrivateModel(options, owner, input.model);
  const text = await requestPrivateSkill(options, selected.apiKey, {
    skillId: input.skillKey, model: selected.model, facts: input.facts,
    reasoningEffort: input.reasoningEffort, maxOutputTokens: input.maxOutputTokens,
  }, signal, fetchCompactProvider);
  return { artifact: { text }, diagnostics: { execution: 'private-skill', requestCount: 1 } };
}

async function selectedPrivateModel(options: NonNullable<ReturnType<typeof privateSkillOptions>>, owner: string, model: string) {
  const selected = await options.resolveModel(owner, model);
  if (selected.kind !== 'text' || selected.protocol !== 'chat' || selected.baseUrl.replace(/\/+$/, '') !== options.provider) {
    throw new BridgeRequestError('请在设置中选择你自己的黑马 API 文字模型连接（Chat Completions）', 'private_skill_model_connection_invalid');
  }
  return selected;
}

export async function callPrivateSkill(
  request: AgentsChatRequest,
  skillKey: string,
  options: NonNullable<ReturnType<typeof privateSkillOptions>>,
  signal: AbortSignal,
  fetcher: typeof fetch = fetchCompactProvider,
  onText?: (delta: string) => Promise<void>,
) {
  const skill = resolvePrivateSkill(skillKey);
  if (!skill || !request.userId) throw new BridgeRequestError('云端技能或当前用户身份无效', 'private_skill_scope_invalid');
  if ((skill.context !== 'media' && (request.referenceImages.length || request.assetInputs.length))
    || isJsonObject(request.turnContext.outputContract)) {
    throw new BridgeRequestError('所选技能不能使用本次附件或输出合同', 'single_call_text_inputs_required');
  }

  const selected = await selectedPrivateModel(options, request.userId, request.model);
  const prepared = await collectSingleCallContext(request, skill.reads, signal);
  const projectFacts = prepared.facts[0]?.data;
  if (skill.context !== 'none' && !isJsonObject(projectFacts)) {
    throw new BridgeRequestError('本次需要的项目资料未准备好，模型尚未调用', 'private_skill_facts_missing');
  }
  const text = await requestPrivateSkill(options, selected.apiKey, {
    skillId: skillKey, model: selected.model, input: request.prompt, suppliedContext: request.systemPrompt,
    ...(projectFacts ? { projectFacts } : {}),
    ...(skill.context === 'media' ? { media: prepared.media } : {}),
    ...(request.reasoningEffort ? { reasoningEffort: request.reasoningEffort } : {}),
    ...(request.maxOutputTokens ? { maxOutputTokens: request.maxOutputTokens } : {}),
  }, signal, fetcher, onText);
  return { text, contextReads: prepared.facts };
}

async function requestPrivateSkill(options: NonNullable<ReturnType<typeof privateSkillOptions>>, apiKey: string,
  body: Record<string, unknown>, signal: AbortSignal, fetcher: typeof fetch, onText?: (delta: string) => Promise<void>) {
  signal.throwIfAborted();
  const url = new URL(options.route, options.baseUrl);
  const authorization = await options.authorization(url);
  let response: Response;
  try {
    response = await fetcher(url.href, {
      method: 'POST', redirect: 'error', signal,
      headers: {
        ...authorization,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'X-Ming-Model-Key': apiKey,
      },
      body: JSON.stringify(body),
    });
  } catch {
    signal.throwIfAborted();
    throw new BridgeRequestError('云端技能连接中断，请先核对调用记录。未自动重发。', 'private_skill_transport_failed', 502);
  }
  return readPrivateEvents(response, onText);
}
