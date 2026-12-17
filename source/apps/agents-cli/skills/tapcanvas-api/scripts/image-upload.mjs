/** Fetch only an existing image, then prepare the documented local /assets/upload form. */
export async function existingImageUpload(input, fetchImpl = fetch) {
  if (!input?.projectId || !input.name || !input.sourceUrl) throw new Error('image-upload-url requires projectId, name and sourceUrl');
  const source = new URL(input.sourceUrl);
  if (!['https:', 'http:'].includes(source.protocol) || source.username || source.password) throw new Error('Image source must be a credential-free HTTP(S) URL');
  const response = await fetchImpl(source.href, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Existing image fetch failed (${response.status})`);
  const maxBytes = 30 * 1024 * 1024;
  if (Number(response.headers.get('content-length')) > maxBytes) throw new Error('Existing image exceeds 30MB');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Existing image response has no bytes');
  const chunks = []; let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) { await reader.cancel(); throw new Error('Existing image exceeds 30MB'); }
    chunks.push(value);
  }
  const bytes = Buffer.concat(chunks);
  const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg = bytes[0] === 255 && bytes[1] === 216;
  const webp = bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP';
  if (!png && !jpeg && !webp) throw new Error('Existing image is not PNG/JPEG/WebP');
  const mime = png ? 'image/png' : jpeg ? 'image/jpeg' : 'image/webp';
  const ext = png ? 'png' : jpeg ? 'jpg' : 'webp';
  const body = new FormData();
  body.set('file', new Blob([bytes], { type: mime }), `recovered.${ext}`);
  for (const key of ['projectId','name','prompt','vendor','modelKey','taskKind']) if (typeof input[key] === 'string') body.set(key,input[key]);
  return body;
}
