import {Hono} from 'hono';
import {z} from 'zod';
import type {AppEnv} from '../../types';
import {authMiddleware} from '../../middleware/auth';
import {resolveLocalAssetStorageConfig} from './local-asset-storage';
import {prepareLocalVideoPreview} from './local-video-preview';

export const localVideoPreviewRouter=new Hono<AppEnv>();
localVideoPreviewRouter.post('/',authMiddleware,async c=>{
  const userId=c.get('userId');
  if (!userId) return c.json({message:'请先登录'},401);
  const parsed=z.object({sourceUrl:z.string().url()}).safeParse(await c.req.json().catch(()=>null));
  if (!parsed.success) return c.json({message:'原片地址不完整'},400);
  const config=resolveLocalAssetStorageConfig();
  if (!config) return c.json({message:'当前环境未启用本机视频预览'},503);
  try {return c.json(await prepareLocalVideoPreview({config,userId,sourceUrl:parsed.data.sourceUrl}));}
  catch (error) {
    console.error('[local-video-preview] failed',{userId,sourceUrl:parsed.data.sourceUrl,error});
    if (error instanceof Error && 'status' in error) throw error;
    return c.json({message:'视频预览准备失败：'+(error instanceof Error?error.message:String(error))},422);
  }
});
