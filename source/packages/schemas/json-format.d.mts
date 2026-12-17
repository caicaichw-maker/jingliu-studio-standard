export type ReadJSONResult = { value: unknown; normalized: string; changes: string[] }
export function readRecoverableJSON(raw: string): ReadJSONResult
