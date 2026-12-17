import type { AgentsChatResponseDto } from '../../api/server'
type TraceCanvasMutation=NonNullable<NonNullable<AgentsChatResponseDto['trace']>['canvasMutation']>
/** A chat receipt may focus persisted work. It never authorizes executing media nodes. */
export function resolveAiChatReloadPlan(input:{newNodeIds:readonly string[];traceCanvasMutation?:TraceCanvasMutation|null;failedTurn:boolean}):{focusNodeIds:string[]}{
 return {focusNodeIds:Array.from(new Set(input.newNodeIds.map(id=>id.trim()).filter(Boolean)))}
}
