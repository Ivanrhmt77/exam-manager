import {
  ArrowLeft,
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardList,
  FileQuestion,
  FileText,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Library,
  Sparkles,
  UserCheck,
  Tags,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react"
import type { UserRole } from "@/lib/auth"

export type NavItem = {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
}

export type NavGroup = {
  label?: string
  items: NavItem[]
}

export const NAVIGATION: Record<UserRole, NavGroup[]> = {
  lecturer: [
    {
      label: "Utama",
      items: [
        { label: "Dashboard", to: "/", icon: LayoutDashboard, end: true },
        { label: "Mata Kuliah Saya", to: "/courses", icon: BookOpen },
        { label: "Kelas Saya", to: "/classes", icon: Users },
      ],
    },
    {
      label: "Akun",
      items: [{ label: "Profil", to: "/profile", icon: UserRound }],
    },
  ],
  admin: [
    {
      label: "Utama",
      items: [
        { label: "Dashboard", to: "/admin", icon: LayoutDashboard, end: true },
        { label: "Dosen", to: "/admin/lecturers", icon: UserRound },
        { label: "Mahasiswa", to: "/admin/students", icon: GraduationCap },
        { label: "Program Studi", to: "/admin/study-programs", icon: Building2 },
        { label: "Mata Kuliah", to: "/admin/courses", icon: Library },
        { label: "Penugasan Dosen", to: "/admin/assignments", icon: UserCheck },
        { label: "Kelas", to: "/admin/classes", icon: Users },
        { label: "Kalender Akademik", to: "/admin/academic-calendar", icon: CalendarDays },
      ],
    },
    {
      label: "Akun",
      items: [{ label: "Profil", to: "/admin/profile", icon: UserRound }],
    },
  ],
  student: [
    {
      label: "Utama",
      items: [
        { label: "Dashboard", to: "/student", icon: LayoutDashboard, end: true },
        { label: "Kelas Saya", to: "/student/classes", icon: Users },
        { label: "Ujian", to: "/student/exams", icon: ClipboardList },
      ],
    },
    {
      label: "Akun",
      items: [{ label: "Profil", to: "/student/profile", icon: UserRound }],
    },
  ],
}

export function courseNavigation(courseId: string): NavGroup[] {
  return [
    { items: [{ label: "Mata Kuliah Saya", to: "/courses", icon: ArrowLeft, end: true }] },
    {
      label: "Mata Kuliah",
      items: [
        { label: "Ringkasan", to: `/courses/${courseId}`, icon: LayoutDashboard, end: true },
        { label: "Materi", to: `/courses/${courseId}/materials`, icon: FileText },
        { label: "Topik", to: `/courses/${courseId}/topics`, icon: Tags },
        { label: "Generasi Soal", to: `/courses/${courseId}/generations`, icon: Sparkles },
        { label: "Bank Soal", to: `/courses/${courseId}/bank`, icon: FileQuestion },
        { label: "Paket Soal", to: `/courses/${courseId}/question-sets`, icon: Layers },
        { label: "Ujian", to: `/courses/${courseId}/exams`, icon: ClipboardList },
      ],
    },
  ]
}

export function profilePath(role: UserRole) {
  if (role === "admin") return "/admin/profile"
  if (role === "student") return "/student/profile"
  return "/profile"
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  const first = parts[0][0]
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ""
  return (first + last).toUpperCase()
}
