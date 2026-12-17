import { ModelConnectionError } from './connection.mjs';
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type AutoDLConnection = { token: string; timeoutMs?: number };
export type AutoDLSubmission = { requestId: string; workflowId: string; body: { [key: string]: JsonValue } };
export type AutoDLTaskStatus = 'queued' | 'running' | 'succeeded' | 'failed';
export type AutoDLTaskSnapshot = { taskId: string; status: AutoDLTaskStatus; results: unknown[]; raw: Record<string, unknown> };
export type AutoDLDiagnostic = { requestId?: string; workflowId?: string; taskId?: string; response?: unknown };
export const AUTODL_CAPABILITIES: Readonly<{ cancel: false; idempotency: false }>;
export class AutoDLClientError extends ModelConnectionError {
  submissionUncertain: boolean;
  details: AutoDLDiagnostic;
  constructor(message: string, options?: AutoDLDiagnostic & { code?: string; status?: number; submissionUncertain?: boolean });
}
export function submitAutoDLWorkflow(input: AutoDLConnection, submission: AutoDLSubmission, fetchImpl?: typeof fetch, signal?: AbortSignal): Promise<AutoDLTaskSnapshot>;
export function queryAutoDLWorkflow(input: AutoDLConnection, taskId: string, fetchImpl?: typeof fetch, signal?: AbortSignal): Promise<AutoDLTaskSnapshot>;
