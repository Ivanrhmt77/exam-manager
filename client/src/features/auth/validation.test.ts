import { describe, expect, it } from "vitest"
import { validateChangePassword, validateLogin } from "@/features/auth/validation"

describe("validateLogin", () => {
  it("requires email and password", () => {
    expect(validateLogin({ email: " ", password: "" })).toEqual({
      email: "Email wajib diisi.",
      password: "Kata sandi wajib diisi.",
    })
  })

  it("rejects malformed email", () => {
    expect(validateLogin({ email: "dosen@", password: "x" }).email).toBe("Format email tidak valid.")
  })

  it("accepts valid input", () => {
    expect(validateLogin({ email: "dosen@pens.ac.id", password: "secret" })).toEqual({})
  })
})

describe("validateChangePassword", () => {
  const valid = { currentPassword: "lama12345", newPassword: "baru12345", confirmPassword: "baru12345" }

  it("accepts valid input", () => {
    expect(validateChangePassword(valid)).toEqual({})
  })

  it("enforces minimum length", () => {
    expect(validateChangePassword({ ...valid, newPassword: "pendek", confirmPassword: "pendek" }).newPassword).toBe(
      "Kata sandi baru minimal 8 karakter.",
    )
  })

  it("rejects reusing the current password", () => {
    expect(
      validateChangePassword({ ...valid, newPassword: "lama12345", confirmPassword: "lama12345" }).newPassword,
    ).toBe("Kata sandi baru harus berbeda dari kata sandi saat ini.")
  })

  it("requires matching confirmation", () => {
    expect(validateChangePassword({ ...valid, confirmPassword: "beda12345" }).confirmPassword).toBe(
      "Konfirmasi kata sandi tidak sama.",
    )
  })
})
