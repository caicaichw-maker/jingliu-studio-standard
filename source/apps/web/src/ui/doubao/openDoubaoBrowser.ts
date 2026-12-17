import { doubaoState } from './useDoubao'

/** Show the installed browser manager without selecting an account or generating. */
export async function openDoubaoBrowser(): Promise<void> {
  await doubaoState.operate('show-manager', {})
}
