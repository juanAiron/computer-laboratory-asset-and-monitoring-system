import api from '../../api/client'

export const MAX_ASSET_IMAGE_BYTES = 5 * 1024 * 1024

export function isSupportedAssetImage(file) {
  return ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    && file.size <= MAX_ASSET_IMAGE_BYTES
}

export function uploadAssetImage(assetId, file, editLockToken) {
  const formData = new FormData()
  formData.append('file', file)
  const config = editLockToken
    ? { headers: { 'X-Asset-Edit-Lock-Token': editLockToken } }
    : undefined
  return api.post(`/assets/${assetId}/image`, formData, config)
}
