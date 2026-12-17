import type {ModelConnection,ModelConnectionInput,PublicConnection} from './connection.mjs';
export type ModelKind = 'text'|'image'|'video'|'audio';
export type ModelProtocol = 'chat'|'responses'|'images'|'videos'|'volcengine-ark'|'minimax-video'|'speech'|'autodl-comfyui';
export type ModelProfileInput = Omit<ModelConnectionInput,'apiKey'|'model'> & {apiKey?:string;model?:string;id?:string;name:string;kind:ModelKind;protocol:ModelProtocol;enabled:boolean;meta?:Record<string,unknown>};
export type ModelProfile = ModelConnection & {id:string;ownerId:string;name:string;kind:ModelKind;protocol:ModelProtocol;enabled:boolean;meta?:Record<string,unknown>};
export type PublicModelProfile = PublicConnection & Omit<ModelProfile,'apiKey'|'ownerId'> & {requestModelKey:string};
export function modelRequestKey(connectionId:string,model:string):string;
export class ModelRegistry {
  constructor(options:{filePath:string;encryptionKey:string});
  list(ownerId:string):Promise<PublicModelProfile[]>;
  save(ownerId:string,input:ModelProfileInput):Promise<PublicModelProfile>;
  remove(ownerId:string,id:string):Promise<void>;
  get(ownerId:string,id:string):Promise<ModelProfile>;
  freezeVideo(ownerId:string,profile:ModelProfile,submission?:Record<string,unknown>):Promise<string>;
  recordVideoObservation(ownerId:string,snapshotId:string,observation:Record<string,unknown>):Promise<void>;
  reserveVideoSubmission(ownerId:string,profile:ModelProfile,submission:Record<string,unknown>):Promise<{snapshotId:string;fresh:boolean}>;
  resolveVideoSnapshot(ownerId:string,snapshotId:string):Promise<ModelProfile>;
  resolve(ownerId:string,requestModelKey:string):Promise<ModelProfile>;
}
