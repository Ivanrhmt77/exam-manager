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

const ACCOUNT: NavGroup = { label: "Akun", items: [] }

export const NAVIGATION: Record<UserRole, NavGroup[]> = {
  lecturer: [
    {
      items: [
        { label: "Dashboard", to: "/", icon: LayoutDashboard, end: true },
        { label: "Mata Kuliah Saya", to: "/courses", icon: BookOpen },
        { label: "Kelas Saya", to: "/classes", icon: Users },
      ],
    },
    { ...ACCOUNT, items: [{ label: "Profil", to: "/profile", icon: UserRound }] },
  ],
  admin: [
    { items: [{ label: "Dashboard", to: "/admin", icon: LayoutDashboard, end: true }] },
    {
      label: "Pengguna",
      items: [
        { label: "Dosen", to: "/admin/lecturers", icon: UserRound },
        { label: "Mahasiswa", to: "/admin/students", icon: GraduationCap },
      ],
    },
    {
      label: "Akademik",
      items: [
        { label: "Program Studi", to: "/admin/study-programs", icon: Building2 },
        { label: "Mata Kuliah", to: "/admin/courses", icon: Library },
        { label: "Pengampu Mata Kuliah", to: "/admin/assignments", icon: UserCheck },
        { label: "Kelas", to: "/admin/classes", icon: Users },
        { label: "Kalender Akademik", to: "/admin/academic-calendar", icon: CalendarDays },
      ],
    },
    { ...ACCOUNT, items: [{ label: "Profil", to: "/admin/profile", icon: UserRound }] },
  ],
  student: [
    {
      items: [
        { label: "Dashboard", to: "/student", icon: LayoutDashboard, end: true },
        { label: "Kelas Saya", to: "/student/classes", icon: Users },
        { label: "Ujian", to: "/student/exams", icon: ClipboardList },
      ],
    },
    { ...ACCOUNT, items: [{ label: "Profil", to: "/student/profile", icon: UserRound }] },
  ],
}

export function courseNavigation(courseId: string): NavGroup[] {
  const base = `/courses/${courseId}`
  return [
    { items: [{ label: "Semua mata kuliah", to: "/courses", icon: ArrowLeft, end: true }] },
    { items: [{ label: "Ringkasan", to: base, icon: LayoutDashboard, end: true }] },
    {
      label: "Bahan ajar",
      items: [
        { label: "Materi", to: `${base}/materials`, icon: FileText },
        { label: "Topik", to: `${base}/topics`, icon: Tags },
      ],
    },
    {
      label: "Soal",
      items: [
        { label: "Generasi Soal", to: `${base}/generations`, icon: Sparkles },
        { label: "Bank Soal", to: `${base}/bank`, icon: FileQuestion },
        { label: "Paket Soal", to: `${base}/question-sets`, icon: Layers },
      ],
    },
    { label: "Ujian", items: [{ label: "Ujian", to: `${base}/exams`, icon: ClipboardList }] },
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
