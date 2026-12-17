export const mediaEvidenceTool = {
  name: 'tapcanvas_media_evidence_get',
  description: 'Read explicitly attached current-canvas media. Locally measure video, extract timed frames and the actual audio; never calls an AI model or changes the canvas. Requires exact node IDs; no arbitrary paths or URLs.',
  parameters: { type: 'object', properties: { inputs: { type: 'array', minItems: 1, maxItems: 12, items: { type: 'object', properties: { nodeId: { type: 'string' }, role: { type: 'string' }, mediaType: { type: 'string' } }, required: ['nodeId'], additionalProperties: true } },audioTransport:{type:'string',enum:['source','speech-16k-mono'],description:'Declared before decoding; source retains original PCM channels/rate, speech-16k-mono normalizes one WAV for compatible speech input. Never retries or changes the selected model.'} }, required: ['inputs'], additionalProperties: false },
}
