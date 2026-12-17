/** Return false from onFrame to stop at a protocol terminal frame.
 * @param {Response} response
 * @param {(frame:{event:string,data:string})=>void|boolean|Promise<void|boolean>} onFrame
 */
export async function consumeSse(response, onFrame) {
  if (!response.body) throw new Error('流式响应没有正文');
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let buffer='',event='message',data=[],reachedEof=false;
  async function line(value) {
    if(!value){
      const frame=data.length?{event,data:data.join('\n')}:null;
      event='message';data=[];
      return !frame || await onFrame(frame)!==false;
    }
    if(value.startsWith(':'))return true;
    const split=value.indexOf(':'),field=split<0?value:value.slice(0,split);
    let content=split<0?'':value.slice(split+1);if(content.startsWith(' '))content=content.slice(1);
    if(field==='event')event=content;else if(field==='data')data.push(content);
    return true;
  }
  try {
    for(;;){const {done,value}=await reader.read();reachedEof=done;buffer+=done?decoder.decode():decoder.decode(value,{stream:true});
      let split;while((split=buffer.indexOf('\n'))>=0){if(!await line(buffer.slice(0,split).replace(/\r$/,'')))return;buffer=buffer.slice(split+1);}
      if(buffer.length>4_000_000)throw new Error('流式响应单帧超过限制');
      if(done){if(buffer&&!await line(buffer.replace(/\r$/,'')))return;await line('');break;}
    }
  }finally{try{if(!reachedEof)await reader.cancel();}finally{reader.releaseLock();}}
}
