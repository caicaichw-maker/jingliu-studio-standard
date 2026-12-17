// Retry only retrieval of an existing result. This function never submits generation.
export async function downloadAssetSource(input: {
 fetchResponse: (signal: AbortSignal) => Promise<Response>;
 timeoutMs?: number;
 attempts?: number;
 retryDelayMs?: number;
 onRetry?: (error: unknown, attempt: number) => void;
}): Promise<Response> {
 const attempts=input.attempts ?? 3;
 let lastError: unknown;
 for(let attempt=1;attempt<=attempts;attempt+=1) {
  try {
   const signal=AbortSignal.timeout(input.timeoutMs ?? 120_000);
   const response=await input.fetchResponse(signal);
   if(!response.ok) {
    await response.body?.cancel();
    throw new Error(`生成结果下载失败：HTTP ${response.status}`);
   }
   if(response.headers.get('content-type')?.toLowerCase().startsWith('image/')) {
    // Finish reading under the same deadline before passing bytes to Node/storage streams.
    const bytes=await response.arrayBuffer();
    const expected=response.headers.get('content-length');
    if(bytes.byteLength===0 || expected && !response.headers.has('content-encoding') && Number(expected)!==bytes.byteLength) {
     throw new Error('生成图片下载不完整');
    }
    const headers=new Headers(response.headers);
    headers.delete('content-encoding');
    headers.set('content-length',String(bytes.byteLength));
    return new Response(bytes,{status:response.status,headers});
   }
   return response;
  } catch(error: unknown) {
   lastError=error;
   if(attempt===attempts)break;
   input.onRetry?.(error,attempt);
   await new Promise(resolve=>setTimeout(resolve,input.retryDelayMs ?? 1000*attempt));
  }
 }
 throw lastError;
}
