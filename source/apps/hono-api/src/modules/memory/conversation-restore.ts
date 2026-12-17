import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AppContext } from '../../types';
import { AppError } from '../../middleware/error';
import { getFlowForOwner } from '../flow/flow.repo';
import { appendPublicChatMessage, findPublicChatSessionByKey, listPublicChatMessages, resolveOrCreatePublicChatSession } from '../apiKey/public-chat-session.repo';

export const ConversationRestoreSchema = z.object({
  projectId: z.string().min(1).max(120), flowId: z.string().min(1).max(120), conversationId: z.string().uuid(),
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(100000) }).strict()).min(1).max(80),
}).strict();

/** Restore supplied, previously saved text into a separate owner-authorized archive. No generation. */
export async function restoreCanvasConversation(c: AppContext, userId: string, input: z.infer<typeof ConversationRestoreSchema>) {
  const flow = await getFlowForOwner(c.env.DB, input.flowId, userId);
  if (!flow || flow.project_id !== input.projectId) throw new AppError('画布不可访问', { status: 404, code: 'conversation_restore_scope' });
  const sessionKey = `project:${input.projectId}:flow:${input.flowId}:conversation:${input.conversationId}:lane:general:skill:default`;
  const identity = (index: number, content: string) => 'conversation-restore:' + createHash('sha256').update(JSON.stringify([userId, sessionKey, index, input.messages[index].role, content])).digest('hex');
  const expected = new Set(input.messages.map((message, index) => identity(index, message.content)));
  let session = await findPublicChatSessionByKey(c.env.DB, { userId, sessionKey });
  if (session) {
    const existing = await listPublicChatMessages(c.env.DB, { userId, sessionId: session.id, limit: 80 });
    if (existing.some(message => !expected.has(message.id))) throw new AppError('目标已有独立对话，未覆盖任何消息', { status: 409, code: 'conversation_restore_target_not_empty' });
  }
  const now = Date.now();
  session = await resolveOrCreatePublicChatSession(c.env.DB, { id: session?.id ?? randomUUID(), userId, sessionKey, nowIso: new Date(now).toISOString() });
  if (!session) throw new Error('无法创建恢复会话');
  for (const [index, message] of input.messages.entries()) await appendPublicChatMessage(c.env.DB, {
    id: identity(index, message.content), userId, sessionId: session.id, role: message.role, content: message.content,
    nowIso: new Date(now + index).toISOString(),
  });
  return { sessionKey, messageCount: input.messages.length };
}
