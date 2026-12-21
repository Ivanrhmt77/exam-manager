import { Outlet, createBrowserRouter } from "react-router"
import { AuthProvider, RequireAuth, RequireRole, type UserRole } from "@/lib/auth"
import RoleShell from "@/shared/RoleShell"
import NotFoundPage from "@/shared/NotFoundPage"
import { ToastProvider } from "@/shared/Toast"
import LoginPage from "@/features/auth/LoginPage"
import ChangePasswordPage from "@/features/auth/ChangePasswordPage"
import ProfilePage from "@/features/auth/ProfilePage"
import AdminDashboardPage from "@/features/admin/AdminDashboardPage"
import UsersPage from "@/features/admin/UsersPage"
import CoursesPage from "@/features/admin/CoursesPage"
import AssignmentsPage from "@/features/admin/AssignmentsPage"
import StudyProgramsPage from "@/features/admin/StudyProgramsPage"
import ClassesPage from "@/features/admin/ClassesPage"
import ClassDetailPage from "@/features/admin/ClassDetailPage"
import AcademicCalendarPage from "@/features/admin/AcademicCalendarPage"
import LecturerDashboardPage from "@/features/lecturer/LecturerDashboardPage"
import MyCoursesPage from "@/features/lecturer/MyCoursesPage"
import CourseLayout from "@/features/lecturer/CourseLayout"
import CourseOverviewPage from "@/features/lecturer/CourseOverviewPage"
import MaterialsPage from "@/features/materials/MaterialsPage"
import MaterialDetailPage from "@/features/materials/MaterialDetailPage"
import TopicsPage from "@/features/topics/TopicsPage"
import GenerationsPage from "@/features/generation/GenerationsPage"
import GenerationReviewPage from "@/features/generation/GenerationReviewPage"
import QuestionBankPage from "@/features/questions/QuestionBankPage"
import QuestionDetailPage from "@/features/questions/QuestionDetailPage"
import QuestionSetsPage from "@/features/question-sets/QuestionSetsPage"
import QuestionSetDetailPage from "@/features/question-sets/QuestionSetDetailPage"
import ExamsPage from "@/features/exams/ExamsPage"
import ExamDetailPage from "@/features/exams/ExamDetailPage"
import MyClassesPage from "@/features/lecturer/MyClassesPage"
import MyClassDetailPage from "@/features/lecturer/MyClassDetailPage"
import StudentDashboardPage from "@/features/student/StudentDashboardPage"
import StudentClassesPage from "@/features/student/StudentClassesPage"
import StudentClassDetailPage from "@/features/student/StudentClassDetailPage"
import StudentExamsPage from "@/features/student/StudentExamsPage"
import StudentExamDetailPage from "@/features/student/StudentExamDetailPage"
import StudentResultPage from "@/features/student/StudentResultPage"
import ExamRoomPage from "@/features/student/ExamRoomPage"
import AttemptReviewPage from "@/features/exams/AttemptReviewPage"

function RootLayout() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Outlet />
      </ToastProvider>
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
          { index: true, element: <LecturerDashboardPage /> },
          { path: "courses", element: <MyCoursesPage /> },
          {
            path: "courses/:courseId",
            element: <CourseLayout />,
            children: [
              { index: true, element: <CourseOverviewPage /> },
              { path: "materials", element: <MaterialsPage /> },
              { path: "materials/:materialId", element: <MaterialDetailPage /> },
              { path: "topics", element: <TopicsPage /> },
              { path: "generations", element: <GenerationsPage /> },
              { path: "generations/:generationId", element: <GenerationReviewPage /> },
              { path: "bank", element: <QuestionBankPage /> },
              { path: "bank/:questionId", element: <QuestionDetailPage /> },
              { path: "question-sets", element: <QuestionSetsPage /> },
              { path: "question-sets/:setId", element: <QuestionSetDetailPage /> },
              { path: "exams", element: <ExamsPage /> },
              { path: "exams/:examId", element: <ExamDetailPage /> },
              { path: "exams/:examId/attempts/:attemptId", element: <AttemptReviewPage /> },
            ],
          },
          { path: "classes", element: <MyClassesPage /> },
          { path: "classes/:id", element: <MyClassDetailPage /> },
          { path: "profile", element: <ProfilePage /> },
        ],
      },
      {
        path: "/admin",
        element: <ProtectedShell role="admin" />,
        children: [
          { index: true, element: <AdminDashboardPage /> },
          { path: "lecturers", element: <UsersPage key="lecturer" role="lecturer" /> },
          { path: "students", element: <UsersPage key="student" role="student" /> },
          { path: "courses", element: <CoursesPage /> },
          { path: "assignments", element: <AssignmentsPage /> },
          { path: "study-programs", element: <StudyProgramsPage /> },
          { path: "classes", element: <ClassesPage /> },
          { path: "classes/:id", element: <ClassDetailPage /> },
          { path: "academic-calendar", element: <AcademicCalendarPage /> },
          { path: "profile", element: <ProfilePage /> },
        ],
      },
      {
        path: "/student",
        element: <ProtectedShell role="student" />,
        children: [
          { index: true, element: <StudentDashboardPage /> },
          { path: "classes", element: <StudentClassesPage /> },
          { path: "classes/:id", element: <StudentClassDetailPage /> },
          { path: "exams", element: <StudentExamsPage /> },
          { path: "exams/:examId", element: <StudentExamDetailPage /> },
          { path: "exams/:examId/result", element: <StudentResultPage /> },
          { path: "profile", element: <ProfilePage /> },
        ],
      },
      {
        path: "/student/exams/:examId/attempt",
        element: (
          <RequireAuth>
            <RequireRole role="student">
              <ExamRoomPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
])
