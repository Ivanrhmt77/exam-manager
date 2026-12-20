import { api } from "@/lib/api"
import type {
  Candidate,
  CandidateInput,
  Generation,
  GenerationDetail,
  GenerationInput,
} from "@/features/generation/generation"

export const generationApi = {
  list: (courseId: string) => api.get<Generation[]>(`/courses/${courseId}/generations`).then((r) => r.data),
  create: (courseId: string, input: GenerationInput) =>
    api.post<Generation>(`/courses/${courseId}/generations`, input).then((r) => r.data),
  get: (id: string) => api.get<GenerationDetail>(`/generations/${id}`).then((r) => r.data),
  remove: (id: string) => api.delete(`/generations/${id}`),
  acceptAll: (id: string) => api.post<{ accepted: number }>(`/generations/${id}/accept-all`).then((r) => r.data),
  rejectAll: (id: string) => api.post<{ rejected: number }>(`/generations/${id}/reject-all`).then((r) => r.data),
  updateCandidate: (id: string, input: CandidateInput) =>
    api.put<Candidate>(`/generated-questions/${id}`, input).then((r) => r.data),
  accept: (id: string) => api.post<Candidate>(`/generated-questions/${id}/accept`).then((r) => r.data),
  reject: (id: string) => api.post<Candidate>(`/generated-questions/${id}/reject`).then((r) => r.data),
}
