import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios"
import { describe, expect, it } from "vitest"
import { classifyAuthError, getApiErrorMessage } from "@/lib/api"

function apiError(status: number, detail?: unknown) {
  const config = { headers: new AxiosHeaders() }
  const response = { status, data: { detail }, statusText: "", headers: {}, config } as AxiosResponse
  return new AxiosError("Request failed", "ERR_BAD_REQUEST", config, null, response)
}

describe("classifyAuthError", () => {
  it("treats 401 with a token as an expired session", () => {
    expect(classifyAuthError(401, "Invalid token", "/auth/me", true)).toBe("unauthorized")
  })

  it("ignores 401 from login or without a token", () => {
    expect(classifyAuthError(401, "Incorrect email or password", "/auth/login", false)).toBeNull()
    expect(classifyAuthError(401, "Not authenticated", "/users", false)).toBeNull()
  })

  it("detects the password change requirement", () => {
    expect(classifyAuthError(403, "PASSWORD_CHANGE_REQUIRED", "/users", true)).toBe("password_change_required")
    expect(classifyAuthError(403, "You don't have permission to access this resource", "/users", true)).toBeNull()
  })
})

describe("getApiErrorMessage", () => {
  it("translates known backend messages", () => {
    expect(getApiErrorMessage(apiError(401, "Incorrect email or password"))).toBe("Email atau kata sandi salah.")
    expect(getApiErrorMessage(apiError(400, "Current password is incorrect"))).toBe("Kata sandi saat ini salah.")
    expect(getApiErrorMessage(apiError(409, "Email already registered"))).toBe("Email sudah terdaftar.")
  })

  it("passes through unknown string details", () => {
    expect(getApiErrorMessage(apiError(409, "Something new happened"))).toBe("Something new happened")
  })

  it("summarizes validation and server errors", () => {
    expect(getApiErrorMessage(apiError(422, [{ msg: "field required" }]))).toBe("Data yang dikirim tidak valid.")
    expect(getApiErrorMessage(apiError(500))).toBe("Terjadi kesalahan pada server. Coba lagi nanti.")
  })

  it("reports network failures", () => {
    const error = new AxiosError("Network Error", "ERR_NETWORK", { headers: new AxiosHeaders() })
    expect(getApiErrorMessage(error)).toBe("Tidak dapat terhubung ke server. Periksa koneksi Anda.")
  })

  it("uses the fallback for non-axios errors", () => {
    expect(getApiErrorMessage(new Error("x"), "Gagal.")).toBe("Gagal.")
  })
})
