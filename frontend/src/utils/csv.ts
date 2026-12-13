import { api } from '@/services/api'

/** Downloads a file from an authenticated endpoint. */
export async function downloadFile(path: string, params: Record<string, unknown>, filename: string) {
  const res = await api.get(path, { params, responseType: 'blob' })
  const url = URL.createObjectURL(res.data as Blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
