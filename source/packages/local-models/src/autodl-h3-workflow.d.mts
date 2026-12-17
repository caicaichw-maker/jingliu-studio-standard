import type { JsonValue } from './autodl-client.mjs';
import type { H3WorkflowConfig } from './h3-workflow-config.mjs';
export const H3_WORKFLOW_ID: 'minimax_h3_lightx2v_v5_15s';
export const H3_WORKFLOW_LABEL: string;
export const H3_VIDEO_OPTIONS: Readonly<{durationOptions:{value:number;label:string}[];sizeOptions:{value:string;label:string;aspectRatio:string}[];resolutionOptions:{value:string;label:string}[];defaultResolution:'768p';maxReferenceImages:9;supportsReferenceImages:true;supportsReferenceVideos:false;supportsReferenceAudios:false;supportsFirstLastFrame:false}>;
export type H3WorkflowInput = {prompt:string;duration:number;resolution:string;ratio:string;references:string[];audios?:string[];seed?:number};
export function buildH3WorkflowBody(input:H3WorkflowInput,workflow?:H3WorkflowConfig):Record<string,JsonValue>;
export function decodeH3Artifacts(results:unknown[]):{type:'video'|'image'|'audio'|'file';sourceUrl:string;extension:string;index:number}[];

