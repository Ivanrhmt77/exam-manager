import { api } from "@/lib/api"
import type {
  AssembleResult,
  AssemblyRule,
  QuestionSet,
  QuestionSetInput,
  QuestionSetSummary,
} from "@/features/question-sets/questionSets"

export const questionSetsApi = {
  list: (courseId: string) =>
    api.get<QuestionSetSummary[]>(`/courses/${courseId}/question-sets`).then((r) => r.data),
  get: (id: string) => api.get<QuestionSet>(`/question-sets/${id}`).then((r) => r.data),
  create: (courseId: string, input: QuestionSetInput) =>
    api.post<QuestionSet>(`/courses/${courseId}/question-sets`, input).then((r) => r.data),
  update: (id: string, input: QuestionSetInput) =>
    api.put<QuestionSet>(`/question-sets/${id}`, input).then((r) => r.data),
  remove: (id: string) => api.delete(`/question-sets/${id}`),
  setItems: (id: string, items: { question_id: string; points: number }[]) =>
    api.put<QuestionSet>(`/question-sets/${id}/items`, { items }).then((r) => r.data),
  assemble: (id: string, rules: AssemblyRule[], dryRun: boolean) =>
    api.post<AssembleResult>(`/question-sets/${id}/assemble`, { rules, dry_run: dryRun }).then((r) => r.data),
}
