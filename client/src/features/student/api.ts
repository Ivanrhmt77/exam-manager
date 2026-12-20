import { api } from "@/lib/api"
import type { ClassItem } from "@/shared/academic"
import type { AnswerInput, Attempt, ExamResult, StudentExam } from "@/features/student/studentExams"

export const studentApi = {
  classes: () => api.get<ClassItem[]>("/student/classes").then((r) => r.data),
  classDetail: (id: string) => api.get<ClassItem>(`/student/classes/${id}`).then((r) => r.data),
  exams: (classId?: string) =>
    api.get<StudentExam[]>("/student/exams", { params: classId ? { class_id: classId } : {} }).then((r) => r.data),
  exam: (id: string) => api.get<StudentExam>(`/student/exams/${id}`).then((r) => r.data),
  start: (id: string) => api.post<Attempt>(`/student/exams/${id}/start`).then((r) => r.data),
  attempt: (examId: string) => api.get<Attempt>(`/student/exams/${examId}/attempt`).then((r) => r.data),
  saveAnswer: (attemptId: string, questionId: string, input: AnswerInput) =>
    api.put(`/student/attempts/${attemptId}/answers/${questionId}`, input),
  submit: (attemptId: string) => api.post(`/student/attempts/${attemptId}/submit`),
  violation: (attemptId: string) =>
    api.post<{ violation_count: number }>(`/student/attempts/${attemptId}/violations`).then((r) => r.data),
  result: (examId: string) => api.get<ExamResult>(`/student/exams/${examId}/result`).then((r) => r.data),
}
