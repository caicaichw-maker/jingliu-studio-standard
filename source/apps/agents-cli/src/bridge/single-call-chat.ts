import { randomUUID } from 'node:crypto';
import { BridgeRequestError, isJsonObject, type AgentsChatRequest } from './contracts.js';
import { executeCompactInstructions } from './compact-skill.js';
import { closeTextResponse } from './text-response.js';
import { HarnessEventProjector, type BridgeStreamEmitter } from './event-projector.js';
import type { HarnessBridgeResult } from './harness-runtime.js';
import { fetchCompactProvider } from './compact-fetch.js';
import { collectSingleCallContext } from './single-call-context.js';
import { loadSingleCallAuthor } from './single-call-author.js';
import { CREATIVE_APP_NAME, CREATIVE_ASSISTANT_NAME } from './creative-assistant-brand.js';
import { callPrivateSkill, privateSkillOptions } from './private-skill-client.js';
import { isPrivateSkillKey } from './private-skill-contract.js';

/** Every explicitly selected Skill uses the document lane; never infer from user prose. */
export async function singleCallChatSkill(request: AgentsChatRequest, directory: string): Promise<string | null> {
  if (!request.requiredSkillCalls.length) return null;
  if (request.requiredSkillCalls.length !== 1) throw new BridgeRequestError('单次技能对话请一次选择一套指令', 'single_call_skill_selection_invalid');
  return request.requiredSkillCalls[0];
}

export async function runSingleCallChat(request: AgentsChatRequest, skillKey: string, directory: string, emit: BridgeStreamEmitter, signal: AbortSignal, fetcher: typeof fetch = fetchCompactProvider, environment = process.env): Promise<HarnessBridgeResult> {
  if (signal.aborted) throw signal.reason;
  const cloud = isPrivateSkillKey(skillKey) && !request.externalSkills.some(skill => skill.key === skillKey)
    ? privateSkillOptions(environment) : null;
  if (isPrivateSkillKey(skillKey) && environment.MING_PRIVATE_SKILL_REQUIRED === '1' && !cloud) {
    throw new BridgeRequestError('当前版本的核心技能需要连接云端服务', 'private_skill_config_invalid', 503);
  }
  if (cloud) {
    const projector = new HarnessEventProjector(request.sessionId, emit);
    projector.start('');
    const started = Date.now();
    const notifyWaiting = () => emit({ event: 'status-update', data: {
      threadId: projector.threadId, turnId: projector.turnId, llmTurn: 1, startedAt: new Date(started).toISOString(),
      phase: 'single_call_waiting', summary: '等待推理模型返回',
    } });
    notifyWaiting();
    const heartbeat = setInterval(notifyWaiting, 15000);
    heartbeat.unref();
    try {
      const { text, contextReads } = await callPrivateSkill(request, skillKey, cloud, signal, fetcher, async delta => { emit({ event: 'content', data: { delta } }); });
      return finishSingleCall(request, skillKey, projector, text, started, contextReads, { execution: 'private-skill' });
    } finally {
      clearInterval(heartbeat);
    }
  }
  const recipe = await loadSingleCallAuthor(request, skillKey, directory, signal);
  if ((!recipe.acceptsMedia && (request.referenceImages.length || request.assetInputs.length)) || isJsonObject(request.turnContext.outputContract)) {
    throw new BridgeRequestError('此技能为单次文字生成，请先将需要改编的小说或剧本正文放入消息；不自动改走多轮工具流程', 'single_call_text_inputs_required');
  }
  const projector = new HarnessEventProjector(request.sessionId, emit);
  projector.start('');
  if (recipe.contextReads.length) emit({ event: 'status-update', data: { threadId: projector.threadId, turnId: projector.turnId, llmTurn: 1, startedAt: new Date().toISOString(), phase: 'single_call_waiting', summary: '准备中' } });
  const prepared = await collectSingleCallContext(request, recipe.contextReads, signal);
  const contextReads = prepared.facts;
  if (prepared.media.length && !recipe.acceptsMedia) throw new BridgeRequestError('所选技能未声明媒体输入', 'single_call_media_denied');
  const started = Date.now();
  let receivedText = false;
  const reportWaiting = () => { if (!receivedText) emit({event:'status-update',data:{threadId:projector.threadId,turnId:projector.turnId,llmTurn:1,startedAt:new Date(started).toISOString(),phase:'single_call_waiting',summary:'等待推理模型返回'}}); };
  reportWaiting();
  const heartbeat = setInterval(reportWaiting, 15000);
  heartbeat.unref();
  let result;
  try { result = await executeCompactInstructions({ skillKey, model: request.model, apiBaseUrl: request.apiBaseUrl, apiKey: request.apiKey,
    apiStyle: request.apiStyle === 'openai-responses' ? 'responses' : 'chat', reasoningEffort: request.reasoningEffort,
    maxOutputTokens: request.maxOutputTokens, maxCalls: 1, facts: { request: request.prompt, suppliedContext: request.systemPrompt, ...(contextReads.length ? { contextReads } : {}) }, media: prepared.media, outputSchema: recipe.schema,
  }, {
    ...recipe.instructions,
    prompt: `你是 ${CREATIVE_APP_NAME} 的创作助手。如需自称，使用 ${CREATIVE_ASSISTANT_NAME}。\n\n${recipe.instructions.prompt}`,
  }, signal, fetcher, async delta => { receivedText = true; emit({ event: 'content', data: { delta } }); });
  } finally { clearInterval(heartbeat); }
  const text = isJsonObject(result.artifact) && typeof result.artifact.text === 'string' ? result.artifact.text : '';
  return finishSingleCall(request, skillKey, projector, text, started, contextReads, result.diagnostics);
}

function finishSingleCall(request: AgentsChatRequest, skillKey: string, projector: HarnessEventProjector, text: string, started: number, contextReads: Record<string, unknown>[], diagnostics: unknown): HarnessBridgeResult {
  const closure = closeTextResponse({ request: { ...request, turnContext: { logicalTaskId: request.turnContext.logicalTaskId ?? randomUUID() } }, text, completed: true, termination: { kind: 'completed' } });
  const response = { id: `single_call_${randomUUID()}`, text, trace: {
    runtime: { engine: 'single-call-skill', model: request.model, requiredSkills: [skillKey], ...closure.runtime },
    toolCalls: [], summary: { totalToolCalls: 0, succeededToolCalls: 0, failedToolCalls: 0, runMs: Date.now() - started, modelRequestCount: 1 },
    completion: closure.completion, runOutcome: closure.runOutcome, authorDiagnostics: diagnostics, contextReads: contextReads.map(item => ({ source: item.source, receivedAt: item.receivedAt })),
  } };
  return { response, text, completed: true, projector };
}
