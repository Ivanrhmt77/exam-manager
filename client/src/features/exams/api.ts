import { api } from "@/lib/api"
import type {
  DocumentFormat,
  DocumentVersion,
  Exam,
  ExamInput,
  ExamParticipant,
  ExamSummary,
  AttemptReview,
  UpcomingExam,
} from "@/features/exams/exams"

export const examsApi = {
  upcoming: () => api.get<UpcomingExam[]>("/me/upcoming-exams").then((r) => r.data),
  forClass: (classId: string) => api.get<ExamSummary[]>(`/me/classes/${classId}/exams`).then((r) => r.data),
  list: (courseId: string) => api.get<ExamSummary[]>(`/courses/${courseId}/exams`).then((r) => r.data),
  get: (id: string) => api.get<Exam>(`/exams/${id}`).then((r) => r.data),
  create: (courseId: string, input: ExamInput & { question_set_id: string }) =>
    api.post<Exam>(`/courses/${courseId}/exams`, input).then((r) => r.data),
  update: (id: string, input: ExamInput) => api.put<Exam>(`/exams/${id}`, input).then((r) => r.data),
  remove: (id: string) => api.delete(`/exams/${id}`),
  syncQuestions: (id: string) => api.post<Exam>(`/exams/${id}/sync-questions`).then((r) => r.data),
  publish: (id: string, showAnswerKey: boolean) =>
    api.post<Exam>(`/exams/${id}/publish`, { show_answer_key: showAnswerKey }).then((r) => r.data),
  unpublish: (id: string) => api.post<Exam>(`/exams/${id}/unpublish`).then((r) => r.data),
  attempt: (examId: string, attemptId: string) =>
    api.get<AttemptReview>(`/exams/${examId}/attempts/${attemptId}`).then((r) => r.data),
  gradeAnswer: (examId: string, attemptId: string, answerId: string, input: { score: number; feedback: string | null }) =>
    api.put<AttemptReview>(`/exams/${examId}/attempts/${attemptId}/answers/${answerId}`, input).then((r) => r.data),
  acceptAi: (examId: string, attemptId: string) =>
    api.post<AttemptReview>(`/exams/${examId}/attempts/${attemptId}/accept-ai`).then((r) => r.data),
  retryAi: (examId: string, attemptId: string) =>
    api.post<AttemptReview>(`/exams/${examId}/attempts/${attemptId}/ai-grading`).then((r) => r.data),
  participants: (id: string) => api.get<ExamParticipant[]>(`/exams/${id}/participants`).then((r) => r.data),
  document: (id: string, version: DocumentVersion, format: DocumentFormat) =>
    api
      .get<ArrayBuffer>(`/exams/${id}/document`, { params: { version, format }, responseType: "arraybuffer" })
      .then((r) => r.data),
}
