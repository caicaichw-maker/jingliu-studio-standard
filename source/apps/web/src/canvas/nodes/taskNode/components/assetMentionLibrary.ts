import type {MaterialAssetDto} from '../../../../api/server'
import type {MentionSuggestionItem} from './PromptSection'

export function materialMentionImage(asset:MaterialAssetDto):string {
 const data=asset.latestVersion?.data??{}
 return [data.imageUrl,data.referenceImageUrl,data.previewUrl,data.thumbnailUrl,data.url].find((value):value is string=>typeof value==='string'&&/^https?:\/\//i.test(value.trim()))?.trim()??''
}
/** Same menu, no copies: project canvas assets are read-only catalog projections. */
export function mergeMentionLibraries(project:MaterialAssetDto[],personal:MaterialAssetDto[]):MaterialAssetDto[]{
 const result:MaterialAssetDto[]=[],seen=new Set<string>()
 for(const asset of [...project.filter(item=>!!materialMentionImage(item)),...personal]){
  const url=materialMentionImage(asset),key=url?JSON.stringify([asset.kind,asset.name,url]):asset.id
  if(seen.has(key))continue
  seen.add(key);result.push(asset)
 }
 return result
}
export function assetToMentionItem(asset:MaterialAssetDto):MentionSuggestionItem{
 const data=asset.latestVersion?.data??{},url=materialMentionImage(asset),token=`asset-${encodeURIComponent(asset.id)}`
 return {username:token,display_name:asset.name,profile_picture_url:url||null,source:'asset',nodeId:null,
  mentionAliases:[asset.id,asset.latestVersion?.id??'',String(data.assetRefId??'')].filter(Boolean),
  assetBinding:{url,assetId:asset.id,assetRefId:token,assetName:asset.name,role:asset.kind==='style'?'style':'reference'},
 }
}
export function materialMentionOrigin(asset:MaterialAssetDto):string{
 const data=asset.latestVersion?.data??{}
 if(asset.origin?.type==='project_node')return `${asset.origin.ownerType==='chapter'?'本项目集数':'本项目主画布'} · ${asset.origin.ownerLabel??asset.origin.ownerId}${typeof data.stateVersion==='string'&&data.stateVersion?` · ${data.stateVersion}`:''}`
 return '个人素材'
}
