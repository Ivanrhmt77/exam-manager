import { Outlet, createBrowserRouter } from "react-router"
import { AuthProvider, RequireAuth, RequireRole, type UserRole } from "@/lib/auth"
import RoleShell from "@/shared/RoleShell"
import PlaceholderPage from "@/shared/PlaceholderPage"
import NotFoundPage from "@/shared/NotFoundPage"
import LoginPage from "@/features/auth/LoginPage"
import ChangePasswordPage from "@/features/auth/ChangePasswordPage"
import ProfilePage from "@/features/auth/ProfilePage"
import StudentDashboardPage from "@/features/student/StudentDashboardPage"

function RootLayout() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  )
}

function ProtectedShell({ role }: { role: UserRole }) {
  return (
    <RequireAuth>
      <RequireRole role={role}>
        <RoleShell role={role} />
      </RequireRole>
    </RequireAuth>
  )
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: "/login", element: <LoginPage /> },
      {
        path: "/change-password",
        element: (
          <RequireAuth>
            <ChangePasswordPage />
          </RequireAuth>
        ),
      },
      {
        path: "/",
        element: <ProtectedShell role="lecturer" />,
        children: [
          {
            index: true,
            element: <PlaceholderPage title="Dashboard" description="Ringkasan aktivitas Anda." milestone="M2" />,
          },
          {
            path: "courses",
            element: (
              <PlaceholderPage
                title="Mata Kuliah Saya"
                description="Mata kuliah yang ditugaskan kepada Anda."
                milestone="M2"
              />
            ),
          },
          {
            path: "classes",
            element: (
              <PlaceholderPage title="Kelas Saya" description="Kelas yang Anda ampu." milestone="M2" />
            ),
          },
          { path: "classes/:id", element: <PlaceholderPage title="Detail Kelas" milestone="M2" /> },
          { path: "profile", element: <ProfilePage /> },
        ],
      },
      {
        path: "/admin",
        element: <ProtectedShell role="admin" />,
        children: [
          {
            index: true,
            element: <PlaceholderPage title="Dashboard" description="Ringkasan data akademik." milestone="M2" />,
          },
          {
            path: "lecturers",
            element: <PlaceholderPage title="Dosen" description="Kelola akun dosen." milestone="M2" />,
          },
          {
            path: "students",
            element: <PlaceholderPage title="Mahasiswa" description="Kelola akun mahasiswa." milestone="M2" />,
          },
          {
            path: "courses",
            element: (
              <PlaceholderPage
                title="Mata Kuliah"
                description="Kelola mata kuliah dan penugasan dosen."
                milestone="M2"
              />
            ),
          },
          {
            path: "classes",
            element: <PlaceholderPage title="Kelas" description="Kelola kelas dan peserta." milestone="M2" />,
          },
          { path: "classes/:id", element: <PlaceholderPage title="Detail Kelas" milestone="M2" /> },
          { path: "profile", element: <ProfilePage /> },
        ],
      },
      {
        path: "/student",
        element: <ProtectedShell role="student" />,
        children: [
          { index: true, element: <StudentDashboardPage /> },
          { path: "profile", element: <ProfilePage /> },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
])
