import type {AppContext} from '../../types'
import {AppError} from '../../middleware/error'
import {localModelRegistry} from './local-models.service'

/** A selected connection/model is validated locally, independently of /models discovery. */
export async function resolveSelectedLocalImageTaskModel(c:AppContext,modelKey:string):Promise<string>{
  const owner=c.get('userId')
  if(!owner)throw new AppError('Unauthorized',{status:401,code:'unauthorized'})
  const profile=await localModelRegistry(c).resolve(owner,modelKey)
  if(profile.kind!=='image'||profile.protocol!=='images')throw new AppError('所选连接不是图片生成协议，未提交图片任务',{
    status:400,code:'local_image_model_kind_mismatch',details:{modelKey,upstreamRequestAttempted:false},
  })
  return modelKey
}
