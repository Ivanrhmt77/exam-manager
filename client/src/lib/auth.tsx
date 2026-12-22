import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { Navigate, useLocation, useNavigate } from "react-router"
import { Loader2 } from "lucide-react"
import { api, clearToken, getToken, setAuthErrorHandler, setToken } from "@/lib/api"
import type { DepartmentBrief, StudyProgramBrief } from "@/shared/academic"

export type UserRole = "admin" | "lecturer" | "student"

export type User = {
  id: string
  email: string
  name: string
  role: UserRole
  nip: string | null
  nrp: string | null
  is_active: boolean
  must_change_password: boolean
  study_program?: StudyProgramBrief | null
  department?: DepartmentBrief | null
}

type LoginResponse = {
  access_token: string
  token_type: string
  must_change_password: boolean
  user: User
}

type AuthStatus = "loading" | "authenticated" | "unauthenticated"

type AuthContextValue = {
  status: AuthStatus
  user: User | null
  login: (email: string, password: string) => Promise<User>
  logout: () => void
  changePassword: (currentPassword: string, newPassword: string) => Promise<User>
}

const CHANGE_PASSWORD_PATH = "/change-password"

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  lecturer: "Dosen",
  student: "Mahasiswa",
}

export function homePath(role: UserRole) {
  if (role === "admin") return "/admin"
  if (role === "student") return "/student"
  return "/"
}

function inSection(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(`${base}/`)
}

export function isPathAllowedForRole(pathname: string, role: UserRole) {
  if (pathname === CHANGE_PASSWORD_PATH) return true
  const isAdminPath = inSection(pathname, "/admin")
  const isStudentPath = inSection(pathname, "/student")
  if (role === "admin") return isAdminPath
  if (role === "student") return isStudentPath
  return !isAdminPath && !isStudentPath && pathname !== "/login"
}

export function resolvePostLoginPath(user: Pick<User, "role" | "must_change_password">, from?: string | null) {
  if (user.must_change_password) return CHANGE_PASSWORD_PATH
  if (from && from !== CHANGE_PASSWORD_PATH && isPathAllowedForRole(from, user.role)) return from
  return homePath(user.role)
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthStatus>(() => (getToken() ? "loading" : "unauthenticated"))

  useEffect(() => {
    if (!getToken()) return
    let active = true
    api
      .get<User>("/auth/me")
      .then((response) => {
        if (!active) return
        setUser(response.data)
        setStatus("authenticated")
      })
      .catch(() => {
        if (!active) return
        clearToken()
        setUser(null)
        setStatus("unauthenticated")
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setAuthErrorHandler((kind) => {
      if (kind === "unauthorized") {
        clearToken()
        setUser(null)
        setStatus("unauthenticated")
        navigate("/login", {
          replace: true,
          state: { from: location.pathname + location.search, expired: true },
        })
        return
      }
      setUser((current) => (current ? { ...current, must_change_password: true } : current))
      navigate(CHANGE_PASSWORD_PATH, { replace: true })
    })
    return () => setAuthErrorHandler(null)
  }, [navigate, location.pathname, location.search])

  const login = useCallback(async (email: string, password: string) => {
    const response = await api.post<LoginResponse>("/auth/login", { email, password })
    setToken(response.data.access_token)
    setUser(response.data.user)
    setStatus("authenticated")
    return response.data.user
  }, [])

  const logout = useCallback(() => {
    clearToken()
    setUser(null)
    setStatus("unauthenticated")
    navigate("/login", { replace: true })
  }, [navigate])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const response = await api.post<User>("/auth/change-password", {
      current_password: currentPassword,
      new_password: newPassword,
    })
    setUser(response.data)
    return response.data
  }, [])

  const value = useMemo(
    () => ({ status, user, login, logout, changePassword }),
    [status, user, login, logout, changePassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used within AuthProvider")
  return context
}

export function useCurrentUser() {
  const { user } = useAuth()
  if (!user) throw new Error("useCurrentUser requires an authenticated user")
  return user
}

function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-muted" role="status">
      <Loader2 className="size-6 animate-spin text-primary-600" aria-hidden="true" />
      <span className="sr-only">Memuat…</span>
    </div>
  )
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, user } = useAuth()
  const location = useLocation()

  if (status === "loading") return <FullPageSpinner />
  if (status === "unauthenticated" || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  if (user.must_change_password && location.pathname !== CHANGE_PASSWORD_PATH) {
    return <Navigate to={CHANGE_PASSWORD_PATH} replace />
  }
  return children
}

export function RequireRole({ role, children }: { role: UserRole; children: ReactNode }) {
  const user = useCurrentUser()
  if (user.role !== role) return <Navigate to={homePath(user.role)} replace />
  return children
}
