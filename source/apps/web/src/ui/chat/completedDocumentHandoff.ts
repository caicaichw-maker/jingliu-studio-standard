import { parseCreationDocument } from '../../../../../packages/schemas/creation-document'
import { productionSkillStage, retiredProductionSkillKey } from '../../../../../packages/schemas/production-skill-pairs'

type DocumentMessage = {
  id?: string
  role: string
  content: string
  phase?: string
  kind?: string
  logicalTaskStatus?: string
}

export type DocumentTerminalEvidence = {
  assistantMessageId: string
  status: string
  finalResponse: string | null
}

/** UI continuation follows the document's recorded selection, not a refreshed dropdown. */
export function completedDocumentSkillKey(input: {
  document: { id?: string } | null
  terminal: { assistantMessageId: string; selectedSkill?: { id: string; source: string } | null } | null
  skills: readonly { id: string; source: string; key: string }[]
  activeSkillKey?: string | null
}): string | null {
  if (!input.document) return null
  const terminal = input.terminal
  if (terminal?.selectedSkill && input.document.id === terminal.assistantMessageId) {
    const selected = terminal.selectedSkill
    return input.skills.find(skill => skill.id === selected.id && skill.source === selected.source)?.key
      ?? (selected.source === 'system' ? retiredProductionSkillKey(selected.id) : null)
  }
  return input.activeSkillKey ?? null
}

/** A final-looking recovery summary is not an authored document. Use terminal evidence. */
export function selectCompletedDocument<T extends DocumentMessage>(messages: readonly T[], terminal?: DocumentTerminalEvidence | null): T | null {
  const latest = [...messages].reverse().find(message => message.role === 'assistant')
  if (latest?.phase !== 'final' || latest.kind !== 'result' || !latest.content.trim()) return null
  if (latest.logicalTaskStatus === 'succeeded') return latest
  // Memory history rows carry the durable turn identity and full text but not
  // the live logical status. Verify that exact authored row against the server
  // terminal response; a summary, another turn, or missing status is no proof.
  if (latest.logicalTaskStatus !== undefined) return null
  return terminal?.status === 'succeeded'
    && latest.id === terminal.assistantMessageId
    && Boolean(terminal.finalResponse?.trim())
    && latest.content.trim() === terminal.finalResponse?.trim()
    ? latest : null
}

/** The import action uses the latest exchange and the same turn's saved output. */
export function selectCompletedProductionReply(
  messages: readonly DocumentMessage[],
  skillKey: string | null | undefined,
  terminal?: DocumentTerminalEvidence | null,
): string | null {
  const latest = messages.at(-1)
  const stage = productionSkillStage(skillKey)
  if (latest?.role !== 'assistant' || stage === 'screenplay') return null
  let raw: string | null = null
  if (terminal && terminal.assistantMessageId === latest.id && terminal.status === 'succeeded' && terminal.finalResponse?.trim()) {
    raw = terminal.finalResponse
  } else if (latest.phase === 'final' && latest.kind === 'result' && latest.logicalTaskStatus === 'succeeded') {
    raw = latest.content.trim() ? latest.content : null
  }
  if (!raw) return null
  // Only a declared creation step expects JSON. Other selected skills can
  // expose the import action when their result actually satisfies that format;
  // ordinary prose has no JSON obligation and must not acquire a repair alert.
  if (stage !== 'creation') {
    try { parseCreationDocument(raw) }
    catch { return null }
  }
  return raw
}

export function canSettlePreviousTurn(previousTurnId: string, turn: { turnId: string; state: string; logicalTaskState: { status: string } } | null | undefined): boolean {
  return Boolean(turn && turn.turnId === previousTurnId && (turn.state === 'unknown' || ['succeeded', 'failed', 'cancelled'].includes(turn.logicalTaskState.status)))
}
