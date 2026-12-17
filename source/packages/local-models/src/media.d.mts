import type { ModelProfile } from './registry.mjs';
export type ReferenceImage = {bytes:Uint8Array;mime:string;name:string};
export function imageActionCapabilities(profile:Pick<ModelProfile,'provider'|'protocol'|'baseUrl'|'model'>):{supportsReferenceImages:boolean;supportsMaskEdits:boolean};
export type MediaInput = {prompt:string;size?:string;aspectRatio?:string;resolution?:string;quality?:string;n?:number;seconds?:number;references?:ReferenceImage[];mask?:ReferenceImage};
export function generateImages(profile:ModelProfile,input:MediaInput,fetchImpl?:typeof fetch,signal?:AbortSignal):Promise<{assets:{type:'image';url:string}[];raw:unknown}>;
export function createVideo(profile:ModelProfile,input:MediaInput,fetchImpl?:typeof fetch,signal?:AbortSignal):Promise<{id:string;status:'queued'|'running'|'succeeded'|'failed';raw:unknown}>;
export function pollVideo(profile:ModelProfile,id:string,fetchImpl?:typeof fetch,signal?:AbortSignal):Promise<{status:'queued'|'running'|'succeeded'|'failed';downloadUrl?:string;fileId?:string;raw:unknown}>;
export function downloadVideo(profile:ModelProfile,id:string,fetchImpl?:typeof fetch,signal?:AbortSignal,receipt?:{downloadUrl?:string;fileId?:string}):Promise<Response>;
export function generateSpeech(profile:ModelProfile,input:{input:string;voice:string;speed?:number},fetchImpl?:typeof fetch,signal?:AbortSignal):Promise<Response>;
