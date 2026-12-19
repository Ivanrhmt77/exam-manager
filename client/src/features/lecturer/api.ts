import { api } from "@/lib/api"
import type { ClassItem, ClassStudent, Course, MyCourse } from "@/shared/academic"

export const lecturerApi = {
  courses: () => api.get<MyCourse[]>("/me/courses").then((r) => r.data),
  course: (id: string) => api.get<Course>(`/me/courses/${id}`).then((r) => r.data),
  classes: () => api.get<ClassItem[]>("/me/classes").then((r) => r.data),
  classDetail: (id: string) => api.get<ClassItem>(`/me/classes/${id}`).then((r) => r.data),
  classStudents: (id: string) => api.get<ClassStudent[]>(`/me/classes/${id}/students`).then((r) => r.data),
}
