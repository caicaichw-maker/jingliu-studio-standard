import { buildPublicChatTurnEntityId } from "../apiKey/public-chat-session.repo";

/** Bind a partially published message to its already accepted durable turn. */
export function bindAcceptedConversationMessageIds(input: {
	userId: string;
	sessionKey: string;
	messageIds: readonly string[];
	acceptedTurnIds: readonly string[];
	bindings: ReadonlyMap<string, string>;
}): Map<string, string> {
	const bindings = new Map(input.bindings);
	const messageIds = new Set(input.messageIds);
	for (const turnId of input.acceptedTurnIds) {
		for (const kind of ["user_message", "assistant_message"] as const) {
			const id = buildPublicChatTurnEntityId({ kind, userId: input.userId, sessionKey: input.sessionKey, turnId });
			if (messageIds.has(id) && !bindings.has(id)) bindings.set(id, turnId);
		}
	}
	return bindings;
}
