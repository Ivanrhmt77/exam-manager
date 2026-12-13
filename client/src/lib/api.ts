import axios, { AxiosError } from "axios"

const TOKEN_KEY = "exam_manager_token"

export const API_BASE_URL = `${import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000"}/api/v1`

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export type AuthErrorKind = "unauthorized" | "password_change_required"

let authErrorHandler: ((kind: AuthErrorKind) => void) | null = null

export function setAuthErrorHandler(handler: ((kind: AuthErrorKind) => void) | null) {
  authErrorHandler = handler
}

export function classifyAuthError(
  status: number | undefined,
  detail: unknown,
  url: string | undefined,
  hadToken: boolean,
): AuthErrorKind | null {
  if (status === 401 && hadToken && !url?.endsWith("/auth/login")) return "unauthorized"
  if (status === 403 && detail === "PASSWORD_CHANGE_REQUIRED") return "password_change_required"
  return null
}

export const api = axios.create({ baseURL: API_BASE_URL })

api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ detail?: unknown }>) => {
    const hadToken = Boolean(error.config?.headers?.Authorization)
    const kind = classifyAuthError(
      error.response?.status,
      error.response?.data?.detail,
      error.config?.url,
      hadToken,
    )
    if (kind && authErrorHandler) authErrorHandler(kind)
    return Promise.reject(error)
  },
)

const DETAIL_MESSAGES: Record<string, string> = {
  "Incorrect email or password": "Email atau password salah.",
  "Current password is incorrect": "Password saat ini salah.",
  "New password must differ from the current password":
    "Password baru harus berbeda dari password saat ini.",
  "Not authenticated": "Sesi Anda berakhir. Silakan masuk kembali.",
  "Invalid token": "Sesi Anda berakhir. Silakan masuk kembali.",
  PASSWORD_CHANGE_REQUIRED: "Anda harus mengganti password terlebih dahulu.",
  "You don't have permission to access this resource":
    "Anda tidak memiliki akses ke halaman ini.",
}

export function getApiErrorMessage(error: unknown, fallback = "Terjadi kesalahan. Coba lagi.") {
  if (!axios.isAxiosError(error)) return fallback
  if (!error.response) return "Tidak dapat terhubung ke server. Periksa koneksi Anda."
  const { status, data } = error.response
  const detail = (data as { detail?: unknown } | undefined)?.detail
  if (typeof detail === "string") return DETAIL_MESSAGES[detail] ?? detail
  if (status === 422) return "Data yang dikirim tidak valid."
  if (status >= 500) return "Terjadi kesalahan pada server. Coba lagi nanti."
  return fallback
}
