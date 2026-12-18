import { api } from "@/lib/api"
import type { Material, MaterialTopic } from "@/features/materials/materials"

export type MaterialUpload = {
  file: File
  title: string
  description: string
  manualTopics: string[] | null
}

export const materialsApi = {
  list: (courseId: string) => api.get<Material[]>(`/courses/${courseId}/materials`).then((r) => r.data),
  get: (id: string) => api.get<Material>(`/materials/${id}`).then((r) => r.data),
  upload: (courseId: string, input: MaterialUpload, onProgress?: (percent: number) => void) => {
    const form = new FormData()
    form.append("file", input.file)
    if (input.title.trim()) form.append("title", input.title.trim())
    if (input.description.trim()) form.append("description", input.description.trim())
    for (const name of input.manualTopics ?? []) form.append("manual_topics", name.trim())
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
  bulkRemove: (courseId: string, materialIds: string[]) =>
    api
      .post<{ deleted: number }>(`/courses/${courseId}/materials/bulk-delete`, { material_ids: materialIds })
      .then((r) => r.data),
  file: (id: string) => api.get<Blob>(`/materials/${id}/file`, { responseType: "blob" }).then((r) => r.data),
  preview: (id: string) =>
    api.get<ArrayBuffer>(`/materials/${id}/preview`, { responseType: "arraybuffer" }).then((r) => r.data),
  topics: (id: string) => api.get<MaterialTopic[]>(`/materials/${id}/segments`).then((r) => r.data),
  reprocess: (id: string, manualTopics?: string[] | null) =>
    api
      .post<Material>(
        `/materials/${id}/reprocess`,
        manualTopics === undefined ? undefined : { manual_topics: manualTopics?.map((name) => name.trim()) ?? null },
      )
      .then((r) => r.data),
}
