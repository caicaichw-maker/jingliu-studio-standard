export function consumeSse(response: Response, onFrame: (frame:{event:string;data:string})=>void|boolean|Promise<void|boolean>): Promise<void>;
