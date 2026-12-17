'use strict';
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {stat}=require('node:fs/promises');
const run=promisify(execFile);

// One low-resolution decode at a time. A hover over another clip never queues work.
function createQuicklookSheets(ffmpeg){
  const cache=new Map();
  let pending=null;
  return async function sheet(file,duration){
    if(!Number.isFinite(duration)||duration<=0||duration>120)return null;
    const info=await stat(file);
    const key=JSON.stringify([file,info.size,info.mtimeMs,duration]);
    const cached=cache.get(key);
    if(cached){cache.delete(key);cache.set(key,cached);return cached;}
    if(pending)return pending.key===key?pending.result:null;
    const result=run(ffmpeg,['-hide_banner','-loglevel','error','-nostdin','-threads','1','-filter_threads','1',
      '-protocol_whitelist','file','-f','mov','-i',file,'-map','0:v:0','-an','-sn',
      '-vf',`fps=24/${duration}:start_time=0,scale=320:180:force_original_aspect_ratio=decrease:force_divisible_by=2,tpad=stop_mode=clone:stop=24,tile=6x4`,
      '-frames:v','1','-c:v','mjpeg','-threads','1','-q:v','4','-f','image2pipe','pipe:1'],
      {windowsHide:true,encoding:'buffer',maxBuffer:2*1024*1024,timeout:20000})
      .then(({stdout})=>{
        const sheet='data:image/jpeg;base64,'+stdout.toString('base64');
        cache.set(key,sheet);
        if(cache.size>16)cache.delete(cache.keys().next().value);
        return sheet;
      }).finally(()=>{pending=null;});
    pending={key,result};
    return result;
  };
}
module.exports={createQuicklookSheets};
