import { describe, expect, it } from "vitest"
import { homePath, isPathAllowedForRole, resolvePostLoginPath } from "@/lib/auth"

describe("homePath", () => {
  it("returns the home of each role", () => {
    expect(homePath("admin")).toBe("/admin")
    expect(homePath("lecturer")).toBe("/")
    expect(homePath("student")).toBe("/student")
  })
})

describe("isPathAllowedForRole", () => {
  it("restricts admin to the admin section", () => {
    expect(isPathAllowedForRole("/admin", "admin")).toBe(true)
    expect(isPathAllowedForRole("/admin/lecturers", "admin")).toBe(true)
    expect(isPathAllowedForRole("/", "admin")).toBe(false)
    expect(isPathAllowedForRole("/student", "admin")).toBe(false)
  })

  it("restricts student to the student section", () => {
    expect(isPathAllowedForRole("/student/profile", "student")).toBe(true)
    expect(isPathAllowedForRole("/admin", "student")).toBe(false)
    expect(isPathAllowedForRole("/classes", "student")).toBe(false)
  })

  it("gives lecturer the root shell only", () => {
    expect(isPathAllowedForRole("/", "lecturer")).toBe(true)
    expect(isPathAllowedForRole("/classes/123", "lecturer")).toBe(true)
    expect(isPathAllowedForRole("/administration", "lecturer")).toBe(true)
    expect(isPathAllowedForRole("/admin/classes", "lecturer")).toBe(false)
    expect(isPathAllowedForRole("/student", "lecturer")).toBe(false)
    expect(isPathAllowedForRole("/login", "lecturer")).toBe(false)
  })

  it("allows the change password page for every role", () => {
    expect(isPathAllowedForRole("/change-password", "admin")).toBe(true)
    expect(isPathAllowedForRole("/change-password", "student")).toBe(true)
  })
})

describe("resolvePostLoginPath", () => {
  it("forces the change password page when required", () => {
    expect(resolvePostLoginPath({ role: "lecturer", must_change_password: true }, "/classes")).toBe(
      "/change-password",
    )
  })

  it("returns to the previous page when the role may open it", () => {
    expect(resolvePostLoginPath({ role: "lecturer", must_change_password: false }, "/classes")).toBe("/classes")
    expect(resolvePostLoginPath({ role: "admin", must_change_password: false }, "/admin/classes")).toBe(
      "/admin/classes",
    )
  })

  it("falls back to the role home otherwise", () => {
    expect(resolvePostLoginPath({ role: "student", must_change_password: false }, "/admin")).toBe("/student")
    expect(resolvePostLoginPath({ role: "admin", must_change_password: false })).toBe("/admin")
    expect(resolvePostLoginPath({ role: "lecturer", must_change_password: false }, "/change-password")).toBe("/")
  })
})
