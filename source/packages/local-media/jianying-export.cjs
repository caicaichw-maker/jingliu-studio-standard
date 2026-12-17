'use strict';
// Draft schema adapted from the existing FrameFlow desktop exporter.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFile}=require('node:child_process'),{promisify}=require('node:util');
const run=promisify(execFile),uid=()=>crypto.randomUUID().toUpperCase(),portable=p=>p.replace(/\\/g,'/');
const blankMaterials=()=>Object.fromEntries('ai_translates audio_balances audio_effects audio_fades audio_track_indexes audios beats canvases chromas color_curves digital_humans drafts effects flowers green_screens handwrites hsl images log_color_wheels loudnesses manual_deformations masks material_animations material_colors multi_language_refs placeholders plugin_effects primary_color_wheels realtime_denoises shapes smart_crops smart_relights sound_channel_mappings speeds stickers tail_leaders text_templates texts time_marks transitions video_effects video_trackings videos vocal_beautifys vocal_separations'.split(' ').map(k=>[k,[]]));
function buildDraft({name,id,clips,width,height,now=Date.now()}){
 const materials=blankMaterials(),segments=[],materialIds=new Map();let cursor=0;
 for(const c of clips){
  const speedId=uid();
  let materialId=materialIds.get(c.path);
  if(!materialId){materialId=uid();materialIds.set(c.path,materialId);materials.videos.push({id:materialId,material_id:materialId,local_material_id:'',type:'video',category_name:'local',category_id:'',path:portable(c.path),media_path:'',material_name:c.name,duration:c.mediaDuration,width:c.width,height:c.height,audio_fade:null,check_flag:63487,crop_ratio:'free',crop_scale:1,crop:{upper_left_x:0,upper_left_y:0,upper_right_x:1,upper_right_y:0,lower_left_x:0,lower_left_y:1,lower_right_x:1,lower_right_y:1}});}
  materials.speeds.push({id:speedId,type:'speed',speed:1,curve_speed:null,mode:0});
  segments.push({id:uid(),material_id:materialId,source_timerange:{start:c.start,duration:c.duration},target_timerange:{start:cursor,duration:c.duration},speed:1,volume:c.mute?0:1,last_nonzero_volume:1,extra_material_refs:[speedId],clip:{alpha:1,flip:{horizontal:false,vertical:false},rotation:0,scale:{x:1,y:1},transform:{x:0,y:0}},uniform_scale:{on:true,value:1},common_keyframes:[],keyframe_refs:[],render_index:0,track_render_index:0,track_attribute:0,visible:true,reverse:false,is_tone_modify:false,enable_adjust:true,enable_color_correct_adjust:false,enable_color_curves:true,enable_color_match_adjust:false,enable_color_wheels:true,enable_lut:true,enable_smart_color_adjust:false,hdr_settings:{intensity:1,mode:1,nits:1000}});cursor+=c.duration;
 }
 const platform={app_id:3704,app_source:'lv',app_version:'5.9.0',os:'windows'};
 return{id,name,version:360000,new_version:'110.0.0',duration:cursor,fps:30,canvas_config:{width,height,ratio:'original'},color_space:0,config:{adjust_max_index:1,attachment_info:[],combination_max_index:1,export_range:null,extract_audio_last_index:1,lyrics_recognition_id:'',lyrics_sync:true,lyrics_taskinfo:[],maintrack_adsorb:true,material_save_mode:0,multi_language_current:'none',multi_language_list:[],multi_language_main:'none',multi_language_mode:'none',original_sound_last_index:1,record_audio_last_index:1,sticker_max_index:1,subtitle_keywords_config:null,subtitle_recognition_id:'',subtitle_sync:true,subtitle_taskinfo:[],system_font_list:[],video_mute:false,zoom_info_params:null},cover:null,create_time:Math.floor(now/1000),update_time:Math.floor(now/1000),extra_info:null,free_render_index_mode_on:false,group_container:null,keyframe_graph_list:[],keyframes:{adjusts:[],audios:[],effects:[],filters:[],handwrites:[],stickers:[],texts:[],videos:[]},last_modified_platform:platform,platform,materials,mutable_config:null,relationships:[],render_index_track_mode_on:false,retouch_cover:null,source:'default',static_cover_image_path:'',time_marks:null,tracks:[{id:uid(),type:'video',name:'本集镜头',is_default_name:false,attribute:0,flag:0,segments}]};
}

async function exportDraft({root,name,clips,toolsDirectory,provenance}){
 if(!path.isAbsolute(root)||!fs.statSync(root).isDirectory())throw Error('请在设置中选择剪映草稿总目录');
 if(['draft_content.json','draft_info.json'].some(f=>fs.existsSync(path.join(root,f))))throw Error('不能导入到已有草稿内部，请选择草稿总目录');
 fs.accessSync(root,fs.constants.W_OK);
 if(!clips.length)throw Error('没有可导入的已完成视频');
 const rootFile=path.join(root,'root_meta_info.json'),lockFile=path.join(root,'.mingstudio-export.lock');
 let lock;try{lock=fs.openSync(lockFile,'wx');}catch(e){if(e.code==='EEXIST')throw Error('已有剪映草稿正在导入，请稍后重试');throw e;}
 let stage,folder,temp,published=false,installed=false;
 try{
  const before=fs.existsSync(rootFile)?fs.readFileSync(rootFile,'utf8'):null,registry=before?JSON.parse(before):{all_draft_store:[],draft_ids:0,root_path:portable(root)};
  if(!Array.isArray(registry.all_draft_store))throw Error('剪映草稿列表格式不支持，未修改原草稿');
  const measured=[],probes=new Map();
  for(const c of clips){
   if(!probes.has(c.path))probes.set(c.path,run(path.join(toolsDirectory,'ffprobe.exe'),['-v','error','-show_format','-show_streams','-of','json',c.path],{windowsHide:true,timeout:30000,maxBuffer:1024*1024}));
   const {stdout}=await probes.get(c.path);
   const info=JSON.parse(stdout),v=info.streams?.find(s=>s.codec_type==='video'),duration=Math.round(Number(info.format?.duration)*1e6);
   if(!v||!Number.isFinite(duration)||duration<=0||!(v.width>0&&v.height>0))throw Error(c.name+' 的视频信息无法读取');
   const start=c.startUs??0,used=c.durationUs??duration;
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(used)||start<0||used<=0||start+used>duration+1000)throw Error(c.name+' 的剪辑区间超出源视频时长');
   measured.push({...c,source:c.path,mediaDuration:duration,duration:used,start,width:v.width,height:v.height,mute:false});
  }
  const id=uid(),draftName=(name+'-'+new Date().toISOString().replace(/[:.]/g,'-')).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,100);
  folder=path.join(root,draftName+'-'+id.slice(0,6));
  const stagingPath=path.join(root,'.mingstudio-'+id);
  fs.mkdirSync(stagingPath);stage=stagingPath;fs.mkdirSync(path.join(stage,'materials'));
  const copied=new Map();
  for(const c of measured){
   if(!copied.has(c.source)){
    const filename=String(copied.size+1).padStart(3,'0')+path.extname(c.source);
    await fs.promises.copyFile(c.source,path.join(stage,'materials',filename),fs.constants.COPYFILE_EXCL);
    copied.set(c.source,path.join(folder,'materials',filename));
   }
   c.path=copied.get(c.source);
  }
  const draft=buildDraft({name:draftName,id,clips:measured,width:measured[0].width,height:measured[0].height}),now=Date.now()*1000;
  const cover='draft_cover.jpg',meta={draft_id:id,draft_name:draftName,draft_fold_path:portable(folder),draft_root_path:portable(root),draft_cover:cover,draft_json_file:portable(path.join(folder,'draft_info.json')),draft_is_invisible:false,draft_is_cloud_temp_draft:false,draft_is_ai_shorts:false,draft_is_infinite_canvas_draft:false,draft_is_web_article_video:false,draft_is_pippit_draft:false,draft_need_rename_folder:false,draft_new_version:'',draft_type:'',draft_materials:[0,1,2,3,6,7,8].map(type=>({type,value:[]})),draft_materials_copied_info:[],draft_segment_extra_info:[],draft_timeline_materials_size_:[...copied.keys()].reduce((n,file)=>n+fs.statSync(file).size,0),tm_draft_create:now,tm_draft_modified:now,tm_draft_removed:0,tm_duration:draft.duration,cloud_draft_cover:false,cloud_draft_sync:false};
  for(const f of ['draft_info.json','draft_content.json'])fs.writeFileSync(path.join(stage,f),JSON.stringify(draft),{flag:'wx'});
  fs.writeFileSync(path.join(stage,'draft_meta_info.json'),JSON.stringify(meta),{flag:'wx'});
  fs.writeFileSync(path.join(stage,'mingstudio-import.json'),JSON.stringify({version:1,...provenance,createdAt:new Date().toISOString()}),{flag:'wx'});
  await run(path.join(toolsDirectory,'ffmpeg.exe'),['-hide_banner','-loglevel','error','-ss',String(measured[0].start/1e6),'-i',measured[0].source,'-frames:v','1','-vf','scale=480:-2',path.join(stage,cover)],{windowsHide:true,timeout:30000,maxBuffer:1024*1024});
  if((fs.existsSync(rootFile)?fs.readFileSync(rootFile,'utf8'):null)!==before)throw Error('剪映草稿列表正在变化，请稍后重试；未修改原列表');
  fs.renameSync(stage,folder);stage=undefined;installed=true;
  registry.all_draft_store.unshift({...meta,draft_cover:portable(path.join(folder,cover)),draft_timeline_materials_size:meta.draft_timeline_materials_size_,streaming_edit_draft_ready:true});
  registry.draft_ids=Array.isArray(registry.draft_ids)?[id,...registry.draft_ids]:Number(registry.draft_ids||0)+1;
  const registryTemp=rootFile+'.'+id+'.tmp';fs.writeFileSync(registryTemp,JSON.stringify(registry),{flag:'wx'});temp=registryTemp;
  try{if(before!==null)fs.copyFileSync(rootFile,rootFile+'.mingstudio-'+id+'.bak',fs.constants.COPYFILE_EXCL);if((fs.existsSync(rootFile)?fs.readFileSync(rootFile,'utf8'):null)!==before)throw Error('草稿列表发生变化');fs.renameSync(temp,rootFile);published=true;}catch(e){throw Error('剪映列表登记失败：'+e.message);}
  return{path:folder,name:draftName,clips:measured.length,duration:draft.duration/1e6};
 }finally{
  try{
   if(temp&&fs.existsSync(temp))fs.unlinkSync(temp);
   // Only roll back directories created by this invocation under the chosen root.
   for(const owned of [stage,installed&&!published?folder:null]){
    if(owned&&path.dirname(path.resolve(owned))===path.resolve(root))fs.rmSync(owned,{recursive:true,force:true});
   }
  }finally{fs.closeSync(lock);fs.unlinkSync(lockFile);}
 }
}
module.exports={buildDraft,exportDraft};
