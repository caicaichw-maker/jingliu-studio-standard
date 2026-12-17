import type { PrismaClient } from '../../types';
import { queryOne } from '../../db/db';
import { assertExecutionTraceSchemaReady } from './execution-trace-schema';

/** Read selection and delivery settings at the same database snapshot. */
export async function getExecutionTraceSkillSnapshot(db: PrismaClient, input: {
  traceId: string; userId: string; sessionKey: string; deliverySkillIds: readonly string[];
}) {
  await assertExecutionTraceSchemaReady(db);
  const row = await queryOne<{ selected_skill: unknown; trace_status: string; delivery_prompt: string | null }>(db, `
    SELECT event.payload_json::jsonb #> '{request,chatContext,skill}' AS selected_skill,
      trace.status AS trace_status,
      CASE WHEN trace.status = 'succeeded' AND event.payload_truncated = false
        AND event.payload_json::jsonb #>> '{request,chatContext,skill,id}' = ANY(?::text[])
        AND event.payload_json::jsonb #>> '{request,chatContext,skill,source}' = 'system'
        AND jsonb_typeof(event.payload_json::jsonb #> '{request,prompt}') = 'string'
        THEN event.payload_json::jsonb #>> '{request,prompt}' END AS delivery_prompt
    FROM execution_trace_events AS event
    INNER JOIN execution_traces AS trace
      ON trace.id = event.trace_id AND trace.user_id = event.user_id
    WHERE event.trace_id = ? AND event.user_id = ?
      AND event.event_type = 'request.accepted'
      AND event.payload_json::jsonb #>> '{request,sessionKey}' = ?
    ORDER BY event.seq ASC LIMIT 1`, [input.deliverySkillIds, input.traceId, input.userId, input.sessionKey]);
  const skill = row?.selected_skill;
  if (!row || skill === undefined || skill === null) return null;
  if (typeof skill !== 'object' || Array.isArray(skill) || !('id' in skill) || !('source' in skill)
    || typeof skill.id !== 'string' || !skill.id.trim()
    || (skill.source !== 'system' && skill.source !== 'user' && skill.source !== 'marketplace')) {
    throw new Error('持久回合中的技能身份无效');
  }
  return {
    selectedSkill: { id: skill.id, source: skill.source },
    status: row.trace_status,
    deliveryPrompt: row.delivery_prompt,
  };
}

/** A completed document may read its original settings without granting turn recovery. */
export async function getSucceededExecutionTraceSystemSkillPrompt(db: PrismaClient, input: {
  traceId: string; userId: string; sessionKey: string; skillIds: readonly string[];
}): Promise<string | null> {
  await assertExecutionTraceSchemaReady(db);
  const row = await queryOne<{ prompt: string | null }>(db, `
    SELECT event.payload_json::jsonb #>> '{request,prompt}' AS prompt
    FROM execution_trace_events AS event
    INNER JOIN execution_traces AS trace
      ON trace.id = event.trace_id AND trace.user_id = event.user_id
    WHERE event.trace_id = ? AND event.user_id = ?
      AND trace.status = 'succeeded'
      AND event.event_type = 'request.accepted' AND event.payload_truncated = false
      AND event.payload_json::jsonb #>> '{request,sessionKey}' = ?
      AND event.payload_json::jsonb #>> '{request,chatContext,skill,id}' = ANY(?::text[])
      AND event.payload_json::jsonb #>> '{request,chatContext,skill,source}' = 'system'
      AND jsonb_typeof(event.payload_json::jsonb #> '{request,prompt}') = 'string'
    ORDER BY event.seq ASC LIMIT 1`, [input.traceId, input.userId, input.sessionKey, input.skillIds]);
  return row?.prompt ?? null;
}
