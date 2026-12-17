import type { AppContext, WorkerEnv } from '../../types';
import { AppError } from '../../middleware/error';
import { ModelRegistry } from '../../../../../packages/local-models/src/registry.mjs';

export function localModelOwner(c: AppContext): string {
  const ownerId = c.get('userId');
  if (!ownerId) throw new AppError('Unauthorized', { status: 401, code: 'unauthorized' });
  return ownerId;
}

export function localModelRegistry(c: AppContext): ModelRegistry {
  return modelRegistryFromEnv(c.env);
}

export function modelRegistryFromEnv(env: WorkerEnv): ModelRegistry {
  return new ModelRegistry({
    filePath: String(env.FRAMEFLOW_MODEL_STORE_PATH || process.env.FRAMEFLOW_MODEL_STORE_PATH || ''),
    encryptionKey: String(env.FRAMEFLOW_MODEL_STORE_KEY || process.env.FRAMEFLOW_MODEL_STORE_KEY || ''),
  });
}
