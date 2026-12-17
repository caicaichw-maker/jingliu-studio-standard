import type { AppContext } from '../../types';
import { upsertTaskStatus } from './task-status.repo';
import { TaskResultSchema, type TaskResultDto } from './task.schemas';

export const IMAGE_OUTPUT_RECEIPT_PROVIDER='local_image_output';

// A paid provider output is durable before any network download/post-processing.
export async function withImageOutputReceipt(input: {
 c: AppContext; userId: string; taskId: string;
 generate: () => Promise<TaskResultDto>;
}): Promise<TaskResultDto> {
 const {c,userId,taskId}=input;
 const receipt=await c.env.DB.task_statuses.findUnique({where:{task_id_provider:{task_id:taskId,provider:IMAGE_OUTPUT_RECEIPT_PROVIDER}}});
 if(receipt) {
  if(receipt.user_id!==userId)throw new Error('image output receipt owner mismatch');
  const result=TaskResultSchema.parse(JSON.parse(receipt.data ?? 'null'));
  if(result.status!=='succeeded'||!result.assets.length)throw new Error('image output receipt has no successful output');
  return result;
 }
 const result=await input.generate();
 if(result.status==='succeeded'&&result.assets.length) {
  const now=new Date().toISOString();
  await upsertTaskStatus(c.env.DB,{userId,taskId,provider:IMAGE_OUTPUT_RECEIPT_PROVIDER,status:'completed',data:result,completedAt:now,nowIso:now});
 }
 return result;
}
