export type FieldErrors<K extends string> = Partial<Record<K, string>>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const MIN_PASSWORD_LENGTH = 8

export function validateLogin(values: { email: string; password: string }) {
  const errors: FieldErrors<"email" | "password"> = {}
  const email = values.email.trim()
  if (!email) errors.email = "Email wajib diisi."
  else if (!EMAIL_PATTERN.test(email)) errors.email = "Format email tidak valid."
  if (!values.password) errors.password = "Password wajib diisi."
  return errors
}

export function validateChangePassword(values: {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}) {
  const errors: FieldErrors<"currentPassword" | "newPassword" | "confirmPassword"> = {}
  if (!values.currentPassword) errors.currentPassword = "Password saat ini wajib diisi."
  if (!values.newPassword) errors.newPassword = "Password baru wajib diisi."
  else if (values.newPassword.length < MIN_PASSWORD_LENGTH)
    errors.newPassword = `Password baru minimal ${MIN_PASSWORD_LENGTH} karakter.`
  else if (values.newPassword === values.currentPassword)
    errors.newPassword = "Password baru harus berbeda dari password saat ini."
  if (!values.confirmPassword) errors.confirmPassword = "Konfirmasi password wajib diisi."
  else if (values.confirmPassword !== values.newPassword)
    errors.confirmPassword = "Konfirmasi password tidak sama."
  return errors
}
