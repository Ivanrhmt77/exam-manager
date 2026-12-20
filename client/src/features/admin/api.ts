import { api } from "@/lib/api"
import type { User } from "@/lib/auth"
import type { ImportResult } from "@/features/admin/importFile"
import type { CourseImportRow, UserImportRow } from "@/features/admin/importers"
import type {
  AcademicYearCalendar,
  ClassItem,
  ClassStudent,
  Course,
  CourseCategory,
  DeliveryType,
  Term,
} from "@/shared/academic"

export type ManagedRole = "lecturer" | "student"

export type UserInput = { email: string; name: string; nip?: string; nrp?: string }
export type UserPatch = { name?: string; nip?: string; nrp?: string; is_active?: boolean }

export type CourseInput = {
  code: string
  name: string
  description: string | null
  credits: number
  category: CourseCategory
  delivery_type: DeliveryType
  study_program: string | null
  department: string | null
}

export type Assignment = { id: string; course_id: string; user: User }

export type ClassSchedule = {
  schedule_day: string | null
  schedule_start_time: string | null
  schedule_end_time: string | null
  room: string | null
}

export type ClassCreateInput = ClassSchedule & {
  course_id: string
  lecturer_id: string
  academic_year: number
  term: Term
}

export type ClassPatch = ClassSchedule & { academic_year: number; term: Term }

export type AddStudentsResult = {
  added: ClassStudent[]
  already_enrolled: string[]
  not_found: string[]
}

export type AdminSummary = {
  lecturers: number
  students: number
  courses: number
  classes: number
  active_classes: number
}

export const adminApi = {
  summary: () => api.get<AdminSummary>("/admin/summary").then((r) => r.data),
  academicCalendar: (academicYear: number | null) =>
    api
      .get<AcademicYearCalendar>("/admin/academic-calendar", { params: academicYear === null ? {} : { academic_year: academicYear } })
      .then((r) => r.data),
  saveAcademicCalendar: (academicYear: number, starts: Record<Term, string>) =>
    api.put<AcademicYearCalendar>(`/admin/academic-calendar/${academicYear}`, starts).then((r) => r.data),
  users: (role: ManagedRole) => api.get<User[]>("/users", { params: { role } }).then((r) => r.data),
  allUsers: () => api.get<User[]>("/users").then((r) => r.data),
  importUsers: (role: ManagedRole, rows: UserImportRow[]) =>
    api.post<ImportResult>("/users/import", { role, rows }).then((r) => r.data),
  importCourses: (rows: CourseImportRow[]) =>
    api.post<ImportResult>("/courses/import", { rows }).then((r) => r.data),
  createUser: (role: ManagedRole, input: UserInput) =>
    api.post<User>("/users", { ...input, role }).then((r) => r.data),
  updateUser: (id: string, patch: UserPatch) => api.patch<User>(`/users/${id}`, patch).then((r) => r.data),
  resetPassword: (id: string) => api.post<User>(`/users/${id}/reset-password`).then((r) => r.data),
  deleteUser: (id: string) => api.delete(`/users/${id}`),
  courses: () => api.get<Course[]>("/courses").then((r) => r.data),
  createCourse: (input: CourseInput) => api.post<Course>("/courses", input).then((r) => r.data),
  updateCourse: (id: string, input: Partial<CourseInput>) =>
    api.patch<Course>(`/courses/${id}`, input).then((r) => r.data),
  deleteCourse: (id: string) => api.delete(`/courses/${id}`),
  assignments: (courseId: string) =>
    api.get<Assignment[]>(`/courses/${courseId}/lecturers`).then((r) => r.data),
  assignLecturer: (courseId: string, userId: string) =>
    api.post<Assignment>(`/courses/${courseId}/lecturers`, { user_id: userId }).then((r) => r.data),
  unassignLecturer: (courseId: string, userId: string) => api.delete(`/courses/${courseId}/lecturers/${userId}`),
  classes: () => api.get<ClassItem[]>("/classes").then((r) => r.data),
  classDetail: (id: string) => api.get<ClassItem>(`/classes/${id}`).then((r) => r.data),
  createClass: (input: ClassCreateInput) => api.post<ClassItem>("/classes", input).then((r) => r.data),
  updateClass: (id: string, patch: ClassPatch) => api.patch<ClassItem>(`/classes/${id}`, patch).then((r) => r.data),
  deleteClass: (id: string) => api.delete(`/classes/${id}`),
  classStudents: (id: string) => api.get<ClassStudent[]>(`/classes/${id}/students`).then((r) => r.data),
  addStudents: (id: string, nrps: string[]) =>
    api.post<AddStudentsResult>(`/classes/${id}/students`, { nrps }).then((r) => r.data),
  removeStudent: (classId: string, userId: string) => api.delete(`/classes/${classId}/students/${userId}`),
}
