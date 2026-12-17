import { createHash } from 'node:crypto';
import { BridgeRequestError, isJsonObject, type AgentsChatRequest, type JsonObject } from './contracts.js';
import { validateJsonSchemaStructure } from './json-schema-structural-validator.js';
import type { HarnessDeliveryClosure } from './delivery-contract.js';

/** An explicit empty allowlist is a capability boundary, never an intent classifier. */
export function isToolFreeResponse(request: AgentsChatRequest): boolean {
  if (!request.allowedTools || request.allowedTools.length) return false;
  if (isJsonObject(request.turnContext.outputContract)) {
    throw new BridgeRequestError('空工具白名单不能使用要求工具提交的输出合同；请提供直接回复的 responseFormat', 'text_response_delivery_conflict');
  }
  if (request.remoteTools.length || request.remoteToolCatalog.length || request.requiredSkills.length || request.requiredSkillCalls.length) {
    throw new BridgeRequestError('无工具回复不能同时要求技能或执行工具', 'text_response_capability_conflict');
  }
  const contract = request.turnContext.userIntentContract;
  if (isJsonObject(contract) && isJsonObject(contract.delivery) && contract.delivery.mode !== 'response') {
    throw new BridgeRequestError('无工具回复不能交付项目或媒体状态变更', 'text_response_delivery_conflict');
  }
  return true;
}

export function isDesktopGeneralChat(request: AgentsChatRequest): boolean {
  const context = request.turnContext;
  return request.userId === 'ming-local-owner'
    && request.sessionId?.endsWith(':lane:general:skill:default') === true
    && isJsonObject(context.toolSurfaceConfig) && context.toolSurfaceConfig.mode === 'tapcanvas_public'
    && isJsonObject(context.diagnosticContext) && context.diagnosticContext.requestKind === 'chat'
    && !request.requiredSkills.length && !request.requiredSkillCalls.length
    && !context.outputContract && !context.generationContract && !context.executeForcedAgentDirectly
    && !context.forcedAgentRole && !context.requireAgentsTeamExecution && !context.userIntentContractLocked
    && !context.userIntentContract && !context.requestUserInputResponse
    && !(Array.isArray(context.durableTaskReferences) && context.durableTaskReferences.length);
}

export function canReplyDirectlyInPlainChat(request: AgentsChatRequest): boolean {
  return !request.allowedTools && isDesktopGeneralChat(request);
}
export function textResponsePrompt(request: AgentsChatRequest): string {
  const format = request.turnContext.responseFormat;
  return [request.prompt, ...(format ? ['OUTPUT FORMAT (structural contract):', JSON.stringify(format)] : []),
    'Before answering, internally check that the response addresses the author’s current request and respects the supplied output format. Return only the final response. No tools, workflow execution, external access or claims of saved changes are available.'].join('\n\n');
}
/** Validate only the explicit output protocol and actual model result; never judge prose by keywords. */
export function closeTextResponse(input: { request: AgentsChatRequest; text: string; completed: boolean; termination: JsonObject }): HarnessDeliveryClosure {
  const { request, text } = input, format = request.turnContext.responseFormat;
  const id = request.turnContext.logicalTaskId ?? request.turnContext.publicTurnId;
  if (typeof id !== 'string' || !id) throw new BridgeRequestError('无工具回复缺少回合身份', 'text_response_identity_missing', 502);
  let issue = !input.completed ? '模型未正常完成' : !text.trim() ? '模型返回空正文' : '';
  const schema = isJsonObject(format) && format.type === 'json_schema' && isJsonObject(format.json_schema) ? format.json_schema.schema : null;
  if (!issue && isJsonObject(format) && (format.type === 'json_schema' || format.type === 'json_object')) {
    try {
      const value: unknown = JSON.parse(text);
      if (!isJsonObject(value)) issue = '模型未返回 JSON 对象';
      else if (format.type === 'json_schema' && !isJsonObject(schema)) issue = '调用方缺少 JSON Schema';
      else if (isJsonObject(schema)) issue = validateJsonSchemaStructure({ schema, value }).map(item => `${item.path}: ${item.message}`).join('; ');
    } catch { issue = '模型未返回合法 JSON'; }
  }
  const succeeded = !issue, now = new Date().toISOString(), sha256 = createHash('sha256').update(text).digest('hex');
  const expectedDelivery: JsonObject = { version: 2, delivery: { mode: 'response', mediaType: null, kind: 'tool_free_response', output: '按调用方协议返回文本' },
    must: [{ id: 'response-protocol', statement: '返回已完成且满足显式输出格式的模型文本', source: 'caller' }], forbid: [], prefer: [], confirmedFacts: [], unresolved: [],
    contractHash: `sha256:${createHash('sha256').update(JSON.stringify(format ?? { type: 'text' })).digest('hex')}` };
  const reason = succeeded ? 'delivery_verified' : 'text_response_invalid';
  return {
    succeeded,
    runtime: { terminalAuthority: 'user_delivery', interaction: 'tool_free_response', toolCount: 0,
      physicalRunExit: { version: 1, kind: 'logical_terminal', logicalTaskId: id, taskNodeId: 'root', taskRevision: 0,
        taskStatus: succeeded ? 'satisfied' : 'failed', reasonCode: reason, exitedAt: now, continuationTicket: null },
      terminalDelivery: { version: 1, requestTerminal: { version: 1, terminal: true, status: succeeded ? 'succeeded' : 'failed', reason }, expectedDelivery,
        deliveryEvidence: [{ evidenceId: 'runtime-final-response', kind: 'final_response', sourceRef: 'final_response', requirementIds: ['response-protocol'], attributes: { sha256, textChars: text.length } }],
        deliveryVerification: { version: 2, contractHash: expectedDelivery.contractHash, status: succeeded ? 'satisfied' : 'failed',
          criteria: [{ requirementId: 'response-protocol', status: succeeded ? 'satisfied' : 'failed', evidenceIds: ['runtime-final-response'], reason: issue || '已验证正常完成、文本哈希与调用方结构协议；不作外部执行或创作质量承诺' }], verifiedAt: now } } },
    completion: { version: 1, source: 'terminal_delivery_verifier', terminal: succeeded ? 'success' : 'failure', allowFinish: succeeded,
      failureReason: succeeded ? null : reason, rationale: issue || 'Tool-free response protocol verified.', successCriteria: ['response-protocol'], missingCriteria: succeeded ? [] : ['response-protocol'], requiredActions: [] },
    runOutcome: { version: 1, terminal: true, status: succeeded ? 'succeeded' : 'failed', reason, ...(issue ? { message: issue } : {}) },
  };
}
