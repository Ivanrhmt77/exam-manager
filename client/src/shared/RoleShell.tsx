import { useEffect, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useMatch } from "react-router"
import { LogOut, Menu, X } from "lucide-react"
import AppLogo from "@/shared/AppLogo"
import PeriodChip from "@/shared/PeriodChip"
import { NAVIGATION, courseNavigation, initials, profilePath } from "@/shared/navigation"
import { ROLE_LABELS, useAuth, useCurrentUser, type UserRole } from "@/lib/auth"
import { cn } from "@/lib/utils"

function Avatar({ name }: { name: string }) {
  return (
    <span
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-100 type-label-md text-primary-700"
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  )
}

function Sidebar({ role, onNavigate }: { role: UserRole; onNavigate?: () => void }) {
  const { logout } = useAuth()
  const user = useCurrentUser()
  const courseMatch = useMatch("/courses/:courseId/*")
  const groups = role === "lecturer" && courseMatch?.params.courseId ? courseNavigation(courseMatch.params.courseId) : NAVIGATION[role]

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center border-b border-neutral-200 px-5">
        <AppLogo />
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Navigasi utama">
        {groups.map((group, index) => (
          <div key={group.label ?? index}>
            {group.label && (
              <p className="mb-2 px-3 type-label-sm tracking-wide text-neutral-400 uppercase">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 type-label-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
                        isActive
                          ? "bg-primary-50 text-primary-700"
                          : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
                      )
                    }
                  >
                    <item.icon className="size-4.5 shrink-0" aria-hidden="true" />
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-neutral-200 p-3">
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar name={user.name} />
          <div className="min-w-0 flex-1">
            <p className="truncate type-label-lg text-neutral-900">{user.name}</p>
            <p className="truncate type-body-sm text-neutral-500">{ROLE_LABELS[user.role]}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 type-label-lg text-neutral-600 transition-colors outline-none hover:bg-danger-50 hover:text-danger-700 focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          <LogOut className="size-4.5" aria-hidden="true" />
          Keluar
        </button>
      </div>
    </div>
  )
}

export default function RoleShell({ role }: { role: UserRole }) {
  const user = useCurrentUser()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [drawerOpen])

  return (
    <div className="flex h-screen bg-neutral-50 text-neutral-900">
      <aside className="hidden w-56 shrink-0 border-r border-neutral-200 bg-white lg:block">
        <Sidebar role={role} />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigasi">
          <div className="absolute inset-0 bg-neutral-900/40" onClick={() => setDrawerOpen(false)} />
          <aside className="relative h-full w-64 bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="absolute top-4 right-3 rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100"
              aria-label="Tutup navigasi"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
            <Sidebar role={role} onNavigate={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 lg:px-6">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="rounded-md p-2 text-neutral-600 hover:bg-neutral-100 lg:hidden"
            aria-label="Buka navigasi"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <div className="lg:hidden">
            <AppLogo />
          </div>
          <div className="ml-auto flex items-center gap-3">
            <PeriodChip />
            <Link
              to={profilePath(role)}
              className="flex items-center gap-3 rounded-lg px-2 py-1.5 outline-none hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-primary-500"
              aria-label="Profil saya"
            >
              <span className="hidden text-right sm:block">
                <span className="block type-label-lg text-neutral-900">{user.name}</span>
                <span className="block type-body-sm text-neutral-500">{ROLE_LABELS[user.role]}</span>
              </span>
              <Avatar name={user.name} />
            </Link>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
