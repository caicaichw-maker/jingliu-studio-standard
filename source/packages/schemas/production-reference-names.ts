export type ProductionReferenceName = { id: string; name: string }

function identifierCharacter(character: string | undefined): boolean {
  if (!character) return false
  const code = character.charCodeAt(0)
  return code >= 48 && code <= 57 || code >= 65 && code <= 90 || code >= 97 && code <= 122 || character === '_' || character === '-'
}

/** Exact declared asset identifiers only. Never infer subjects or IDs from prose. */
export function replaceProductionReferenceNames(prompt: string, references: readonly ProductionReferenceName[]): string {
  if (!references.length) return prompt
  const names = new Map<string, string | null>()
  for (const { id, name } of references) {
    if (!id || !name || id === name || prompt.indexOf(id) < 0) continue
    if (names.has(id) && names.get(id) !== name) names.set(id, null)
    else if (!names.has(id)) names.set(id, name)
  }
  const entries = [...names].filter((entry): entry is [string, string] => entry[1] !== null).sort((a, b) => b[0].length - a[0].length)
  if (!entries.length) return prompt
  let output = '', index = 0
  while (index < prompt.length) {
    const match = entries.find(([id]) => prompt.startsWith(id, index) && !identifierCharacter(prompt[index - 1]) && !identifierCharacter(prompt[index + id.length]))
    if (match) { output += match[1]; index += match[0].length }
    else { output += prompt[index]; index += 1 }
  }
  return output
}
