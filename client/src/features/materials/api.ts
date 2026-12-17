import { api } from "@/lib/api"
import type { Material } from "@/features/materials/materials"

export type MaterialUpload = {
  file: File
  title: string
  description: string
}

export const materialsApi = {
  list: (courseId: string) => api.get<Material[]>(`/courses/${courseId}/materials`).then((r) => r.data),
  get: (id: string) => api.get<Material>(`/materials/${id}`).then((r) => r.data),
  upload: (courseId: string, input: MaterialUpload, onProgress?: (percent: number) => void) => {
    const form = new FormData()
    form.append("file", input.file)
    if (input.title.trim()) form.append("title", input.title.trim())
    if (input.description.trim()) form.append("description", input.description.trim())
    return api
      .post<Material>(`/courses/${courseId}/materials`, form, {
        onUploadProgress: (event) => {
          if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100))
        },
      })
      .then((r) => r.data)
  },
  update: (id: string, input: { title: string; description: string | null }) =>
    api.patch<Material>(`/materials/${id}`, input).then((r) => r.data),
  remove: (id: string) => api.delete(`/materials/${id}`),
  file: (id: string) => api.get<Blob>(`/materials/${id}/file`, { responseType: "blob" }).then((r) => r.data),
  preview: (id: string) =>
    api.get<ArrayBuffer>(`/materials/${id}/preview`, { responseType: "arraybuffer" }).then((r) => r.data),
  reprocess: (id: string) => api.post<Material>(`/materials/${id}/reprocess`).then((r) => r.data),
}
