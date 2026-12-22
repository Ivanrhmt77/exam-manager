import { api } from "@/lib/api"
import type { ClassItem, ClassStudent, Course, MyCourse } from "@/shared/academic"
import type { Difficulty, QuestionType } from "@/features/questions/questions"

type ReviewCourse = { id: string; code: string; name: string }

export type LecturerSummary = {
  courses: number
  active_classes: number
  active_students: number
  materials: { total: number; ready: number; processing: number; failed: number }
  topics: number
  questions: {
    total: number
    ai: number
    by_type: Record<QuestionType, number>
    by_difficulty: Record<Difficulty, number>
  }
  generations: { running: number; to_review: number; pending_candidates: number }
  question_sets: number
  exams: { draft: number; scheduled: number; ongoing: number; finished: number }
  answers_to_review: number
  review_generations: {
    id: string
    course: ReviewCourse
    material_title: string | null
    created_at: string
    pending: number
  }[]
  review_exams: { id: string; course: ReviewCourse; title: string; pending: number }[]
}

export const lecturerApi = {
  courses: () => api.get<MyCourse[]>("/me/courses").then((r) => r.data),
  course: (id: string) => api.get<Course>(`/me/courses/${id}`).then((r) => r.data),
  classes: () => api.get<ClassItem[]>("/me/classes").then((r) => r.data),
  classDetail: (id: string) => api.get<ClassItem>(`/me/classes/${id}`).then((r) => r.data),
  summary: () => api.get<LecturerSummary>("/me/summary").then((r) => r.data),
  courseSummary: (id: string) => api.get<LecturerSummary>(`/me/courses/${id}/summary`).then((r) => r.data),
  classStudents: (id: string) => api.get<ClassStudent[]>(`/me/classes/${id}/students`).then((r) => r.data),
}
