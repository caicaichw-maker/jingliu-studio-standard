export type DraftExportInput = { root: string; name: string; clips: Array<{ path: string; name: string }>; toolsDirectory: string; provenance: { projectId: string; flowId: string; nodeIds: string[] } }
export function exportDraft(input: DraftExportInput): Promise<{ path: string; name: string; clips: number; duration: number }>
