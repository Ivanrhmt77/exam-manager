import { api } from "@/lib/api"
import type { Question, QuestionInput, QuestionPage } from "@/features/questions/questions"

export const questionsApi = {
  list: (courseId: string, params: Record<string, string | number>) =>
    api.get<QuestionPage>(`/courses/${courseId}/questions`, { params }).then((r) => r.data),
  get: (id: string) => api.get<Question>(`/questions/${id}`).then((r) => r.data),
  create: (courseId: string, input: QuestionInput) =>
    api.post<Question>(`/courses/${courseId}/questions`, input).then((r) => r.data),
  update: (id: string, input: QuestionInput) => api.put<Question>(`/questions/${id}`, input).then((r) => r.data),
  remove: (id: string) => api.delete(`/questions/${id}`),
  bulkRemove: (courseId: string, questionIds: string[]) =>
    api
      .post<{ deleted: number }>(`/courses/${courseId}/questions/bulk-delete`, { question_ids: questionIds })
      .then((r) => r.data),
}
