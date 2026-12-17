export type H3WorkflowConfig = { inputFormat:'h3-multiref-v1';maxDuration:number;minImages:number;maxImages:number;maxAudios:number;resolutionValues:string[];supportsSeed:boolean };
export type H3WorkflowPreset = {id:string;label:string;config:H3WorkflowConfig};
export const H3_WORKFLOW_PRESETS: readonly H3WorkflowPreset[];
export function normalizeH3WorkflowId(value:unknown):string;
export function normalizeH3WorkflowConfig(value:unknown):H3WorkflowConfig;
export function resolveH3WorkflowConfig(profile:{model:string;meta?:Record<string,unknown>}):H3WorkflowConfig;
export function h3ResolutionValue(resolution:string,ratio:string):string;
export function h3VideoOptions(config:H3WorkflowConfig):{durationOptions:{value:number;label:string}[];sizeOptions:{value:string;label:string;aspectRatio:string}[];resolutionOptions:{value:string;label:string}[];defaultResolution?:string;minReferenceImages:number;maxReferenceImages:number;maxReferenceAudios?:number;supportsReferenceImages:boolean;supportsReferenceAudios:boolean;supportsReferenceVideos:boolean;supportsFirstLastFrame:boolean};

