import { api } from "@/lib/api"
import type { Chunk } from "@/features/materials/materials"

export type Topic = {
  id: string
  course_id: string
  name: string
  description: string | null
  created_at: string
  updated_at: string
}

export type TopicMaterial = {
  material_id: string
  material_title: string
  chunk_count: number
  start_page: number | null
  end_page: number | null
}

export type MergedTopic = {
  id: string
  name: string
  material_titles: string[]
}

export type TopicDetail = Topic & {
  material_count: number
  chunk_count: number
  question_count: number
  materials: TopicMaterial[]
  merged: MergedTopic[]
}

export type TopicMaterialChunks = {
  material_id: string
  material_title: string
  chunks: Chunk[]
}

export type TopicInput = {
  name: string
  description: string | null
}

export const topicsApi = {
  list: (courseId: string) => api.get<TopicDetail[]>(`/courses/${courseId}/topics`).then((r) => r.data),
  chunks: (id: string) => api.get<TopicMaterialChunks[]>(`/topics/${id}/chunks`).then((r) => r.data),
  update: (id: string, input: TopicInput) => api.patch<Topic>(`/topics/${id}`, input).then((r) => r.data),
  bulkRemove: (courseId: string, topicIds: string[]) =>
    api.post<{ deleted: number }>(`/courses/${courseId}/topics/bulk-delete`, { topic_ids: topicIds }).then((r) => r.data),
  merge: (id: string, targetTopicId: string, name: string | null) =>
    api.post(`/topics/${id}/merge`, { target_topic_id: targetTopicId, ...(name === null ? {} : { name }) }),
  split: (id: string, mergedTopicId: string, name: string) =>
    api.post<Topic>(`/topics/${id}/split`, { merged_topic_id: mergedTopicId, name }).then((r) => r.data),
}
