/** Display provenance without rewriting the stored title, source or script. */
export function novelDocumentTitle(data: Record<string, unknown>, title: string): string {
  const artifact = data.novelScriptArtifact
  if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) return title
  return `${data.novelExistingScript === true ? '制作剧本' : '改编剧本'} · ${title}`
}
