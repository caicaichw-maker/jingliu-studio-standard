export type ModelConnectionInput = {provider:'openai-compatible'|'deepseek'|'autodl';baseUrl?:string;apiKey:string;model:string;timeoutMs?:number};
export type ModelEndpointInput = Omit<ModelConnectionInput,'model'>;
export type ModelConnection = Required<ModelConnectionInput>;
export type PublicConnection = Omit<ModelConnection,'apiKey'> & {hasKey:boolean};
export class ModelConnectionError extends Error { status:number;code:string;constructor(message:string,status?:number,code?:string); }
export function normalizeConnection(input:ModelConnectionInput):ModelConnection;
export function normalizeEndpointConnection(input:ModelEndpointInput):Required<ModelEndpointInput>;
export function publicConnection(input:ModelConnectionInput):PublicConnection;
export function listConnectionModels(input:ModelEndpointInput,fetchImpl?:typeof fetch,signal?:AbortSignal):Promise<string[]>;
export function chatWithConnection(input:ModelConnectionInput,body:Record<string,unknown>,fetchImpl?:typeof fetch,signal?:AbortSignal):Promise<Response>;
export function responsesWithConnection(input:ModelConnectionInput,body:Record<string,unknown>,fetchImpl?:typeof fetch,signal?:AbortSignal):Promise<Response>;
export function requestModelEndpoint(input:ModelConnectionInput,endpoint:string,options:RequestInit,fetchImpl?:typeof fetch):Promise<Response>;
