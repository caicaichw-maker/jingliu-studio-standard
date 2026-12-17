import type { PrismaClient } from "@prisma/client";
import { BUILTIN_GREETING_WORKFLOW } from "./system-greeting-workflow";

/** Retire only the automatic attachment; retain definitions, runs and outputs. */
export async function detachBuiltInGreetingWorkflow(db: PrismaClient, ownerId: string): Promise<void> {
	const result = await db.agent_capability_attachments.deleteMany({
		where: {
			id: BUILTIN_GREETING_WORKFLOW.attachmentId,
			user_id: ownerId,
			capability_kind: "workflow",
			source_id: BUILTIN_GREETING_WORKFLOW.flowId,
		},
	});
	console.log(`[startup] retired automatic greeting attachment: ${result.count}`);
}
