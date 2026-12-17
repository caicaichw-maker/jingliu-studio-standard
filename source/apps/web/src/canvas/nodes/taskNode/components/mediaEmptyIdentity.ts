export function mediaEmptyIdentity(data: Record<string, unknown>): { label: string; assetRole?: string } {
  const role = data.novelAssetRole ?? data.replicaAssetRole ?? data.referenceType
  return { label: typeof data.label === 'string' ? data.label : '', assetRole: typeof role === 'string' ? role : undefined }
}
