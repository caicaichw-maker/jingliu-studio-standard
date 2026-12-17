/** The desktop hosts assets locally; its presign route is for configured cloud storage only. */
export function useDirectAssetUpload(file:Pick<File,'type'|'size'>,desktop:boolean):boolean {
  if(desktop){if(file.size>30*1024*1024)throw Error('本机素材上传单个文件上限30MB，请压缩后重试');return false}
  return file.type.toLowerCase().startsWith('video/')||file.type.toLowerCase().startsWith('audio/')||file.size>25*1024*1024
}
