import { isReadOnlyRemoteTool } from './remote-tool-effects.js';
import { responseSourceEvidenceCatalog, bindResponseSources } from "./response-source-evidence.js";
import { USER_INTENT_TOOL, USER_INTENT_TOOL_NAME, freezeHarnessUserIntent } from "./user-intent.js";
import { ARTIFACT_REPORT_PARAMETERS, DELIVERY_EVIDENCE_TOOL, deliveryEvidenceCatalog, inspectArtifactDeliveryReport } from "./artifact-delivery-report.js";
import { STRUCTURED_OUTPUT_TOOL, structuredOutputTool, inspectStructuredSubmission, type StructuredSubmission } from "./structured-output.js";
import { createHash, randomUUID } from "node:crypto";

import type {
  JsonObject,
  RemoteToolConfig,
  RemoteToolDefinition,
} from "./contracts.js";
import { BridgeRequestError, isJsonObject } from "./contracts.js";

export type RemoteToolExecution = Readonly<{
  name: string;
  args: JsonObject;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  status: "succeeded" | "failed";
  outputText: string;
  structuredOutput?: JsonObject;
}>;

export type HarnessDeliveryReport = Readonly<{
  expectedDelivery: JsonObject;
  taskSummary: JsonObject;
  requirementIds: readonly string[];
  successCriteria: readonly string[];
  rationale: string;
  sourceEvidence?: readonly JsonObject[];
  sourceEvidenceByRequirement?: Readonly<Record<string, string[]>>;
}>;

type McpRuntime = {
  tools: readonly RemoteToolDefinition[];
  config: RemoteToolConfig | null;
  executions: RemoteToolExecution[];
  loadedDeferredSchemas: Set<string>;
  deliveryReport: HarnessDeliveryReport | null;
  outputContract: JsonObject | null;
  frozenContract: JsonObject | null;
  intentMutationLocked: boolean;
  artifactReportArgs: JsonObject | null;
  structuredSubmission: StructuredSubmission | null;
  deliveryRepairOnly: boolean;
};

const DELIVERY_REPORT_TOOL: RemoteToolDefinition = {
  name: "report_delivery",
  description:
    "Submit the root agent's final semantic self-check for a response or a non-media state change. Preserve every frozen must requirement exactly. For a frozen state_change, cite successful sourceEvidenceIds for EVERY requirement from get_delivery_evidence; the original intent and contract hash stay unchanged. Media delivery requires the artifact report. Obtain one successful report before the final answer, repairing rejected arguments without repeating settled actions. The Bridge binds receipts and emitted response hashes.",
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      taskGoal: { type: "string", minLength: 1, maxLength: 2_000 },
      requestedOutput: { type: "string", minLength: 1, maxLength: 2_000 },
      taskKind: { type: "string", minLength: 1, maxLength: 160 },
      delivery: {
        type: "object",
        additionalProperties: false,
        properties: {
          mode: { const: "response" },
          mediaType: { type: "null" },
          kind: { type: "string", minLength: 1, maxLength: 160 },
          output: { type: "string", minLength: 1, maxLength: 2_000 },
        },
        required: ["mode", "mediaType", "kind", "output"],
      },
      requirements: {
        type: "array",
        minItems: 1,
        maxItems: 32,
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            id: { type: "string", minLength: 1, maxLength: 120 },
            statement: { type: "string", minLength: 1, maxLength: 600 },
            requiresToolEvidence: { type: "boolean", description: "Agent semantic judgment: true when this requirement asks to read a source or execute a tool before answering." },
            sourceEvidenceIds: { type: "array", items: { type: "string" }, description: "Exact successful source evidence IDs from get_delivery_evidence; reuse settled receipts instead of repeating completed reads." },
          },
          required: ["id", "statement"],
        },
      },
      rationale: { type: "string", minLength: 1, maxLength: 1_000 },
    },
    required: [
      "taskGoal",
      "requestedOutput",
      "taskKind",
      "delivery",
      "requirements",
      "rationale",
    ],
  },
};

const SCHEMA_LOADER_TOOL: RemoteToolDefinition = {
  name: "tapcanvas_get_tool_schema",
  wireName: "tapcanvas_tool_schema_get",
  description:
    "Load the exact current JSON Schema and execution contract for one authorized deferred TapCanvas tool. Call this before invoking a catalog tool.",
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      name: { type: "string", minLength: 1 },
      selector: {
        type: "object",
        additionalProperties: false,
        properties: {
          field: { type: "string", minLength: 1 },
          value: { type: "string", minLength: 1 },
        },
        required: ["field", "value"],
      },
    },
    required: ["name"],
  },
};

type JsonRpcId = string | number | null;

type JsonRpcRequest = Readonly<{
  jsonrpc?: unknown;
  id?: unknown;
  method?: unknown;
  params?: unknown;
}>;

function rpcResult(id: JsonRpcId, result: unknown): JsonObject {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(id: JsonRpcId, code: number, message: string): JsonObject {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function requestId(value: unknown): JsonRpcId {
  return typeof value === "string" || typeof value === "number" || value === null
    ? value
    : null;
}

function textFromPayload(payload: unknown, rawText: string): string {
  if (!isJsonObject(payload)) return rawText;
  if (typeof payload.content === "string" && payload.content.trim()) return payload.content;
  if (typeof payload.text === "string" && payload.text.trim()) return payload.text;
  return rawText;
}

function buildToolRequestBody(
  name: string,
  args: JsonObject,
  config: RemoteToolConfig,
  frozenContract: JsonObject | null,
): JsonObject {
  return {
    toolName: name,
    providerKind: "remote",
    ...(frozenContract ? { userIntentContract: frozenContract, userIntentContractHash: frozenContract.contractHash } : {}),
    args,
    ...(config.projectId ? { canvasProjectId: config.projectId } : {}),
    ...(config.flowId ? { canvasFlowId: config.flowId } : {}),
    ...(config.nodeId ? { canvasNodeId: config.nodeId } : {}),
    ...(config.bookId ? { bookId: config.bookId } : {}),
    ...(config.chapterId ? { chapterId: config.chapterId } : {}),
    ...(config.publicTurnId ? { publicTurnId: config.publicTurnId } : {}),
    ...(config.agentApiJobId ? { agentApiJobId: config.agentApiJobId } : {}),
    ...(config.requestedWorkflowExecutionVariant
      ? { requestedWorkflowExecutionVariant: config.requestedWorkflowExecutionVariant }
      : {}),
		...(config.parentAgentExecution
			? { parentAgentExecution: config.parentAgentExecution }
			: {}),
  };
}

function appendExecution(
  runtime: McpRuntime,
  input: {
    name: string;
    args: JsonObject;
    startedAt: string;
    startedAtMs: number;
    status: "succeeded" | "failed";
    outputText: string;
    structuredOutput?: JsonObject;
  },
): void {
  runtime.executions.push({
    name: input.name,
    args: input.args,
    startedAt: input.startedAt,
    finishedAt: new Date().toISOString(),
    durationMs: Math.max(0, Date.now() - input.startedAtMs),
    status: input.status,
    outputText: input.outputText,
    ...(input.structuredOutput ? { structuredOutput: input.structuredOutput } : {}),
  });
}

async function executeRemoteTool(
  runtime: McpRuntime,
  name: string,
  args: JsonObject,
  signal?: AbortSignal,
): Promise<JsonObject> {
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();
  const definition = runtime.tools.find((tool) => tool.name === name);
  if (!definition) {
    const outputText = `工具不存在或未授权：${name}`;
    appendExecution(runtime, { name, args, startedAt, startedAtMs, status: "failed", outputText });
    return {
      content: [{ type: "text", text: outputText }],
      isError: true,
    };
  }

  // Local protocol tools already have authoritative schemas in this gateway.
  if (name === SCHEMA_LOADER_TOOL.name && typeof args.name === "string") {
    const localNames = [DELIVERY_REPORT_TOOL.name, DELIVERY_EVIDENCE_TOOL.name, USER_INTENT_TOOL_NAME, STRUCTURED_OUTPUT_TOOL];
    const local = localNames.includes(args.name) ? runtime.tools.find(tool => tool.name === args.name) : undefined;
    if (local) {
      const schema = { name: local.name, description: local.description, parameters: local.parameters };
      const outputText = JSON.stringify(schema);
      appendExecution(runtime, { name, args, startedAt, startedAtMs, status: "succeeded", outputText, structuredOutput: schema });
      return { content: [{ type: "text", text: outputText }], structuredContent: schema };
    }
  }

  if (name === USER_INTENT_TOOL_NAME) {
    const frozen = freezeHarnessUserIntent({ args, previous: runtime.frozenContract, locked: runtime.intentMutationLocked });
    if (frozen.contract) runtime.frozenContract = frozen.contract;
    const outputText = frozen.error ?? JSON.stringify({ userIntentContract: frozen.contract, authoringCorrectionAllowed: !runtime.intentMutationLocked });
    appendExecution(runtime, { name, args, startedAt, startedAtMs, status: frozen.contract ? 'succeeded' : 'failed', outputText });
    return { content: [{ type: 'text', text: outputText }], ...(frozen.contract ? { structuredContent: { userIntentContract: frozen.contract } } : { isError: true }) };
  }
  if (name === STRUCTURED_OUTPUT_TOOL && runtime.outputContract) {
    const inspected = inspectStructuredSubmission(runtime.outputContract, args.output);
    runtime.structuredSubmission = inspected.submission;
    const outputText = inspected.submission ? ['Structured output accepted. End this workflow action without rewriting the artifact.',
      ...(inspected.observations.length ? [JSON.stringify({ observations: inspected.observations })] : [])].join('\n')
      : JSON.stringify({ code: 'structured_output_contract_invalid', issues: inspected.issues, observations: inspected.observations,
        requiredAction: 'Repair these structural issues and resubmit output in this same turn.' });
    appendExecution(runtime, { name, args, startedAt, startedAtMs, status: inspected.submission ? 'succeeded' : 'failed', outputText });
    return { content: [{ type: 'text', text: outputText }], ...(inspected.submission ? {} : { isError: true }) };
  }

  if (name === DELIVERY_EVIDENCE_TOOL.name) {
    return { content: [{ type: 'text', text: JSON.stringify({ evidence: deliveryEvidenceCatalog(runtime.executions), sourceEvidence: responseSourceEvidenceCatalog(runtime.executions) }) }] };
  }
  if (name === DELIVERY_REPORT_TOOL.name && isJsonObject(args.expectedDelivery)) {
    const inspected = inspectArtifactDeliveryReport({ args, frozenContract: runtime.frozenContract, executions: runtime.executions });
    runtime.artifactReportArgs = inspected.delivery ? args : null;
    const outputText = inspected.error ?? 'Terminal artifact delivery self-check accepted against real workflow output evidence.';
    appendExecution(runtime, { name, args, startedAt, startedAtMs, status: inspected.delivery ? 'succeeded' : 'failed', outputText });
    return { content: [{ type: 'text', text: outputText }], ...(inspected.delivery ? { structuredContent: inspected.delivery } : { isError: true }) };
  }
  if (name === DELIVERY_REPORT_TOOL.name) {
    return executeDeliveryReport(runtime, args, startedAt, startedAtMs);
  }

  if (definition.schemaDeferred && !runtime.loadedDeferredSchemas.has(name)) {
    const outputText = `工具 ${name} 的精确 schema 尚未加载；必须先调用 tapcanvas_get_tool_schema`;
    appendExecution(runtime, { name, args, startedAt, startedAtMs, status: "failed", outputText });
    return {
      content: [{ type: "text", text: outputText }],
      isError: true,
    };
  }

  if (!runtime.config) {
    const outputText = `远程工具 ${name} 缺少请求级执行配置`;
    appendExecution(runtime, { name, args, startedAt, startedAtMs, status: "failed", outputText });
    return { content: [{ type: "text", text: outputText }], isError: true };
  }
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (runtime.config.authToken) {
    headers.Authorization = runtime.config.authToken.startsWith("Bearer ")
      ? runtime.config.authToken
      : `Bearer ${runtime.config.authToken}`;
  }
  if (runtime.config.apiKey) headers["x-api-key"] = runtime.config.apiKey;

  const wireName = definition.wireName ?? name;
  const mutates = name !== SCHEMA_LOADER_TOOL.name && !isReadOnlyRemoteTool(definition, args);
  if (mutates && runtime.deliveryRepairOnly) {
    const outputText = "delivery_repair_read_only: Repair the delivery report using settled receipts. New side effects are not authorized in this verification repair.";
    appendExecution(runtime, { name, args, startedAt, startedAtMs, status: "failed", outputText });
    return { content: [{ type: "text", text: outputText }], isError: true };
  }
  if (mutates && !runtime.frozenContract && !runtime.outputContract) {
    const outputText = 'user_intent_required: Call record_user_intent with a valid contract before this mutation, then retry the tool. No remote request was dispatched.';
    appendExecution(runtime, { name, args, startedAt, startedAtMs, status: 'failed', outputText });
    return { content: [{ type: 'text', text: outputText }], isError: true };
  }
  if (mutates) runtime.intentMutationLocked = true;
  let response: Response;
  try {
    response = await fetch(runtime.config.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(buildToolRequestBody(wireName, args, runtime.config, runtime.frozenContract)),
      ...(signal ? { signal } : {}),
    });
  } catch (error: unknown) {
    const outputText = `远程工具 ${name} 传输失败：${error instanceof Error ? error.message : String(error)}`;
    appendExecution(runtime, { name, args, startedAt, startedAtMs, status: "failed", outputText });
    return {
      content: [{ type: "text", text: outputText }],
      isError: true,
    };
  }
  const rawText = await response.text();
  let payload: unknown;
  try {
    payload = JSON.parse(rawText) as unknown;
  } catch {
    payload = null;
  }
  const text = textFromPayload(payload, rawText);
  if (!response.ok) {
    const outputText = `远程工具 ${name} 执行失败：HTTP ${response.status} ${text}`;
    appendExecution(runtime, {
      name,
      args,
      startedAt,
      startedAtMs,
      status: "failed",
      outputText,
      ...(isJsonObject(payload) ? { structuredOutput: payload } : {}),
    });
    return {
      content: [
        {
          type: "text",
          text: outputText,
        },
      ],
      isError: true,
    };
  }
  if (name === SCHEMA_LOADER_TOOL.name) {
    const deferredName = typeof args.name === "string" ? args.name.trim() : "";
    if (deferredName) runtime.loadedDeferredSchemas.add(deferredName);
  }
  appendExecution(runtime, {
    name,
    args,
    startedAt,
    startedAtMs,
    status: "succeeded",
    outputText: text,
    ...(isJsonObject(payload) ? { structuredOutput: payload } : {}),
  });
  return {
    content: [{ type: "text", text }],
    ...(isJsonObject(payload) ? { structuredContent: payload } : {}),
  };
}

function requiredText(value: unknown, maxLength: number): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return text && text.length <= maxLength ? text : null;
}

function executeDeliveryReport(
  runtime: McpRuntime,
  args: JsonObject,
  startedAt: string,
  startedAtMs: number,
): JsonObject {
  runtime.deliveryReport = null;
  const taskGoal = requiredText(args.taskGoal, 2_000);
  const requestedOutput = requiredText(args.requestedOutput, 2_000);
  const taskKind = requiredText(args.taskKind, 160);
  const rationale = requiredText(args.rationale, 1_000);
  const delivery = isJsonObject(args.delivery) ? args.delivery : null;
  const deliveryKind = requiredText(delivery?.kind, 160);
  const deliveryOutput = requiredText(delivery?.output, 2_000);
  const rawRequirements = Array.isArray(args.requirements) ? args.requirements : [];
  const requirements: Array<{ id: string; statement: string }> = [];
  const seenIds = new Set<string>();
  for (const item of rawRequirements) {
    if (!isJsonObject(item)) continue;
    const id = requiredText(item.id, 120);
    const statement = requiredText(item.statement, 600);
    if (!id || !statement || seenIds.has(id)) continue;
    seenIds.add(id);
    requirements.push({ id, statement });
  }
  if (
    !taskGoal
    || !requestedOutput
    || !taskKind
    || !rationale
    || !delivery
    || delivery.mode !== "response"
    || delivery.mediaType !== null
    || !deliveryKind
    || !deliveryOutput
    || requirements.length !== rawRequirements.length
    || requirements.length === 0
    || requirements.length > 32
  ) {
    const outputText = JSON.stringify({ code: "response_delivery_contract_invalid",
      message: "report_delivery 参数不满足 response-mode 交付自检合同",
      parameters: DELIVERY_REPORT_TOOL.parameters,
      requiredAction: "Repair the reported structure and call report_delivery again in this same turn before answering. Do not repeat settled actions." });
    appendExecution(runtime, { name: DELIVERY_REPORT_TOOL.name, args, startedAt, startedAtMs, status: "failed", outputText });
    return { content: [{ type: "text", text: outputText }], isError: true };
  }

  const stateChange = isJsonObject(runtime.frozenContract?.delivery)
    && runtime.frozenContract.delivery.mode === 'state_change';
  const boundSources = bindResponseSources(rawRequirements.filter(isJsonObject).map(requirement =>
    stateChange ? { ...requirement, requiresToolEvidence: true } : requirement), runtime.executions);
  if (boundSources.error) {
    appendExecution(runtime, { name: DELIVERY_REPORT_TOOL.name, args, startedAt, startedAtMs, status: 'failed', outputText: boundSources.error });
    return { content: [{ type: 'text', text: boundSources.error }], isError: true };
  }
  const frozenMust = runtime.frozenContract?.must;
  if (Array.isArray(frozenMust) && (frozenMust.length !== requirements.length || frozenMust.some(item => !isJsonObject(item)
    || !requirements.some(requirement => requirement.id === item.id && requirement.statement === item.statement)))) {
    const outputText = 'Response self-check must preserve every frozen must requirement exactly.';
    appendExecution(runtime, { name: DELIVERY_REPORT_TOOL.name, args, startedAt, startedAtMs, status: 'failed', outputText });
    return { content: [{ type: 'text', text: outputText }], isError: true };
  }
  const unsignedContract: JsonObject = {
    version: 2,
    referenceResolution: { mode: "new_task" },
    delivery: {
      mode: "response",
      mediaType: null,
      kind: deliveryKind,
      output: deliveryOutput,
    },
    must: requirements.map((requirement) => ({
      id: requirement.id,
      statement: requirement.statement,
      source: "agent",
      evidence: ["DeepSeek Harness final self-check"],
    })),
    forbid: [],
    prefer: [],
    confirmedFacts: [],
    unresolved: [],
    precedence: ["provider_protocol_limits", "user_must"],
  };
  const contractHash = `sha256:${createHash("sha256")
    .update(JSON.stringify(unsignedContract), "utf8")
    .digest("hex")}`;
  const expectedDelivery: JsonObject = runtime.frozenContract ?? { ...unsignedContract, contractHash };
  const taskSummary: JsonObject = {
    taskGoal,
    requestedOutput,
    taskKind,
    recommendedNextStage: "deliver_verified_response",
    mustStop: false,
    requiresExecutionDelivery: false,
    blockingGaps: [],
    successCriteria: requirements.map((requirement) => requirement.statement),
    deliveryContract: expectedDelivery,
  };
  const report: HarnessDeliveryReport = {
    expectedDelivery,
    sourceEvidence: boundSources.evidence,
    sourceEvidenceByRequirement: boundSources.byRequirement,
    taskSummary,
    requirementIds: requirements.map((requirement) => requirement.id),
    successCriteria: requirements.map((requirement) => requirement.statement),
    rationale,
  };
  runtime.deliveryReport = report;
  const outputText = "响应交付自检已冻结；现在输出与该合同一致的最终正文。";
  appendExecution(runtime, {
    name: DELIVERY_REPORT_TOOL.name,
    args,
    startedAt,
    startedAtMs,
    status: "succeeded",
    outputText,
    structuredOutput: taskSummary,
  });
  return {
    content: [{ type: "text", text: outputText }],
    structuredContent: taskSummary,
  };
}

/** Host-only context prefetch; reuses the exact authorized tool transport and scope. */
export async function readRemoteContext(tools: readonly RemoteToolDefinition[], catalog: readonly RemoteToolDefinition[], config: RemoteToolConfig | null, name: string, args: JsonObject, signal: AbortSignal, timeoutMs = 30_000): Promise<JsonObject> {
  const definition = [...tools, ...catalog].find(tool => tool.name === name);
  if (!definition || !config || !isReadOnlyRemoteTool(definition, args)) {
    throw new BridgeRequestError(`资料读取接口不可用或不是只读接口：${name}`, 'single_call_context_unavailable');
  }
  if (signal.aborted) throw signal.reason;
  const runtime: McpRuntime = { tools: [SCHEMA_LOADER_TOOL, definition], config, executions: [], loadedDeferredSchemas: new Set(), deliveryReport: null, outputContract: null, frozenContract: null, intentMutationLocked: true, artifactReportArgs: null, structuredSubmission: null, deliveryRepairOnly: true };
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  if (definition.schemaDeferred) {
    const schema = await executeRemoteTool(runtime, SCHEMA_LOADER_TOOL.name, { name }, bounded);
    if (schema.isError) throw new BridgeRequestError(`资料接口格式读取失败：${name}`, 'single_call_context_failed', 502);
  }
  const result = await executeRemoteTool(runtime, name, args, bounded);
  if (signal.aborted) throw signal.reason;
  const receipt = runtime.executions.at(-1);
  if (result.isError || !receipt || receipt.status !== 'succeeded') throw new BridgeRequestError(`资料读取失败：${name}；未提交模型请求`, 'single_call_context_failed', 502);
  if (!receipt.structuredOutput || receipt.structuredOutput.ok === false || receipt.structuredOutput.isError === true) throw new BridgeRequestError(`资料接口没有返回成功的结构化结果：${name}；未提交模型请求`, 'single_call_context_failed', 502);
  return { receivedAt: receipt.finishedAt, data: receipt.structuredOutput.data ?? receipt.structuredOutput };
}

export class RequestMcpGateway {
  private readonly runtimes = new Map<string, McpRuntime>();

  register(
    tools: readonly RemoteToolDefinition[],
    catalog: readonly RemoteToolDefinition[],
    config: RemoteToolConfig | null,
    outputContract: JsonObject | null = null,
    frozenContract: JsonObject | null = null,
    intentLocked = false,
  ): string {
    const token = randomUUID();
    const visibleTools = [
      ...(outputContract ? [structuredOutputTool(outputContract)] : [{ ...DELIVERY_REPORT_TOOL,
        description: DELIVERY_REPORT_TOOL.description + ' For media artifacts, use expectedDelivery/criteria with exact terminal artifact evidence IDs from get_delivery_evidence.',
        parameters: {
          type: "object", additionalProperties: false,
          properties: { ...(isJsonObject(DELIVERY_REPORT_TOOL.parameters.properties) ? DELIVERY_REPORT_TOOL.parameters.properties : {}),
            ...(isJsonObject(ARTIFACT_REPORT_PARAMETERS.properties) ? ARTIFACT_REPORT_PARAMETERS.properties : {}) },
          required: ["rationale"],
          anyOf: [{ required: DELIVERY_REPORT_TOOL.parameters.required }, { required: ARTIFACT_REPORT_PARAMETERS.required }],
        } }, DELIVERY_EVIDENCE_TOOL, USER_INTENT_TOOL]),
      ...tools.filter((tool) =>
        tool.name !== "tapcanvas_tool_schema_get" && tool.name !== DELIVERY_REPORT_TOOL.name && tool.name !== STRUCTURED_OUTPUT_TOOL && tool.name !== DELIVERY_EVIDENCE_TOOL.name && tool.name !== USER_INTENT_TOOL_NAME
      ),
      SCHEMA_LOADER_TOOL,
      ...catalog.filter((tool) => tool.name !== STRUCTURED_OUTPUT_TOOL && tool.name !== DELIVERY_EVIDENCE_TOOL.name && tool.name !== USER_INTENT_TOOL_NAME && tool.name !== DELIVERY_REPORT_TOOL.name),
    ];
    this.runtimes.set(token, {
      tools: visibleTools,
      config,
      executions: [],
      loadedDeferredSchemas: new Set<string>(),
      deliveryReport: null,
      outputContract,
      frozenContract,
      intentMutationLocked: intentLocked,
      artifactReportArgs: null,
      structuredSubmission: null,
      deliveryRepairOnly: false,
    });
    return token;
  }

  executions(token: string): readonly RemoteToolExecution[] {
    return [...(this.runtimes.get(token)?.executions ?? [])];
  }

  beginDeliveryRepair(token: string): void {
    const runtime = this.runtimes.get(token);
    if (!runtime) throw new Error("MCP runtime is unavailable for delivery repair");
    runtime.deliveryRepairOnly = true;
  }

  deliveryReport(token: string): HarnessDeliveryReport | null {
    return this.runtimes.get(token)?.deliveryReport ?? null;
  }

  userIntentContract(token: string): JsonObject | null {
    return this.runtimes.get(token)?.frozenContract ?? null;
  }

  artifactDelivery(token: string): JsonObject | null {
    const runtime = this.runtimes.get(token);
    if (!runtime?.artifactReportArgs) return null;
    return inspectArtifactDeliveryReport({ args: runtime.artifactReportArgs, frozenContract: runtime.frozenContract, executions: runtime.executions }).delivery;
  }

  structuredSubmission(token: string): StructuredSubmission | null {
    return this.runtimes.get(token)?.structuredSubmission ?? null;
  }

  unregister(token: string): void {
    this.runtimes.delete(token);
  }

  has(token: string): boolean {
    return this.runtimes.has(token);
  }

  async handle(token: string, authorization: string | undefined, body: unknown): Promise<{
    status: number;
    body?: unknown;
  }> {
    const runtime = this.runtimes.get(token);
    if (!runtime || authorization !== `Bearer ${token}`) {
      return { status: 401, body: rpcError(null, -32001, "unauthorized") };
    }
    if (Array.isArray(body)) {
      const results = await Promise.all(
        body.map((entry) => this.handleMessage(runtime, entry)),
      );
      const visible = results.filter((entry): entry is JsonObject => entry !== null);
      return visible.length > 0 ? { status: 200, body: visible } : { status: 202 };
    }
    const result = await this.handleMessage(runtime, body);
    return result ? { status: 200, body: result } : { status: 202 };
  }

  private async handleMessage(runtime: McpRuntime, value: unknown): Promise<JsonObject | null> {
    if (!isJsonObject(value)) return rpcError(null, -32600, "invalid request");
    const request = value as JsonRpcRequest;
    const id = requestId(request.id);
    const method = typeof request.method === "string" ? request.method : "";
    if (!Object.prototype.hasOwnProperty.call(request, "id") && method.startsWith("notifications/")) {
      return null;
    }
    if (method === "initialize") {
      return rpcResult(id, {
        protocolVersion: "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "TapCanvas Harness Tool Gateway", version: "1.0.0" },
      });
    }
    if (method === "ping") return rpcResult(id, {});
    if (method === "tools/list") {
      return rpcResult(id, {
        tools: runtime.tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.parameters,
        })),
      });
    }
    if (method === "tools/call") {
      const params = isJsonObject(request.params) ? request.params : {};
      const name = typeof params.name === "string" ? params.name.trim() : "";
      const args = isJsonObject(params.arguments) ? params.arguments : {};
      if (!name) return rpcError(id, -32602, "tool name is required");
      try {
        return rpcResult(id, await executeRemoteTool(runtime, name, args));
      } catch (error: unknown) {
        return rpcResult(id, {
          content: [
            {
              type: "text",
              text: `远程工具 ${name} 执行异常：${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        });
      }
    }
    return rpcError(id, -32601, `method not found: ${method}`);
  }
}

