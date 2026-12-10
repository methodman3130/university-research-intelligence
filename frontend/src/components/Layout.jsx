import { useEffect, useState } from "react"
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { useAuth } from "../auth/AuthContext"
import Logo from "./Logo"

const nav = [
  ["/", "Dashboard"],
  ["/opportunities", "Opportunities"],
  ["/venues", "Publication Venues"],
  ["/research", "Research Registry"],
  ["/research/analytics", "Research Analytics"],
  ["/sources", "Sources"],
]

/**
 * The sidebar used to double as the phone nav too, reflowed into a
 * horizontally-scrolling strip of pills below `lg`. It worked, but a
 * strip of unlabelled, partially-offscreen buttons reads as an unfinished
 * mobile layout rather than a deliberate one -- nothing tells a first-time
 * visitor there's more to scroll to, and the strip ate vertical space on
 * every single page before any real content appeared.
 *
 * Below `lg` this is now a fixed top bar (brand + a hamburger) with the
 * same sidebar sliding in from the left as an overlay drawer, closing on
 * navigation, on Escape, or on a backdrop tap -- the same pattern as the
 * two full-width action buttons already use (`w-full sm:w-auto`) applied
 * to navigation instead of buttons. `lg` and up is untouched: the fixed,
 * always-visible sidebar from before.
 */
export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)

  // Closing on route change covers the common case (tapping a link), but
  // a user can also navigate via the browser's own back/forward buttons
  // while the drawer is open, which doesn't fire a click on any NavLink.
  useEffect(() => { setDrawerOpen(false) }, [location.pathname])

  useEffect(() => {
    if (!drawerOpen) return
    function onKeyDown(e) {
      if (e.key === "Escape") setDrawerOpen(false)
    }
    document.addEventListener("keydown", onKeyDown)
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = ""
    }
  }, [drawerOpen])

  async function handleLogout() {
    await logout()
    navigate("/login", { replace: true })
  }

  const sidebarContent = (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Logo size={36} />
          <h1 className="text-base font-black leading-tight text-balance">
            UC Research Opportunities Hub
          </h1>
        </div>
        <button
          onClick={() => setDrawerOpen(false)}
          aria-label="Close menu"
          className="-mr-1 shrink-0 rounded-lg p-1.5 text-uc-100 hover:bg-white/10 lg:hidden"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <p className="mt-2 text-xs text-uc-200">Grants &amp; Calls Tracker · University Research Office</p>
      <nav className="mt-6 space-y-1.5">
        {[...nav, ...(user?.role === "SYSTEM_ADMIN" ? [["/admin/users", "User management"]] : [])].map(([to, label]) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) =>
              `block rounded-xl px-4 py-3 text-sm font-semibold transition ${
                isActive ? "bg-white text-uc-900" : "text-uc-100 hover:bg-white/10"
              }`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto border-t border-white/10 pt-4">
        {user && (
          <div className="mb-3">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-uc-200">{user.email}</p>
          </div>
        )}
        <button onClick={handleLogout} className="w-full rounded-xl px-4 py-2 text-left text-sm text-uc-100 hover:bg-white/10">
          Log out
        </button>
      </div>
    </>
  )

  return (
    <div className="min-h-screen">
      {/* Phone / tablet top bar -- replaces the old horizontal pill strip.
          print:hidden matches the sidebar below so neither prints. */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-uc-900/10 bg-uc-950 px-4 py-3 text-white print:hidden lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <Logo size={28} />
          <span className="truncate text-sm font-bold">UC Research Opportunities Hub</span>
        </div>
        <button
          onClick={() => setDrawerOpen(true)}
          aria-label="Open menu"
          aria-expanded={drawerOpen}
          className="shrink-0 rounded-lg p-2 text-uc-100 hover:bg-white/10"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </header>

      {/* Backdrop, phone/tablet only, only while the drawer is open. */}
      <div
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-slate-950/50 transition-opacity lg:hidden ${
          drawerOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      {/* Phone/tablet drawer: fixed, slides in from the left. */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-uc-950 p-6 text-white transition-transform duration-200 ease-out lg:hidden ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Desktop sidebar: unchanged, always visible, no drawer behaviour. */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:bg-uc-950 lg:p-6 lg:text-white print:hidden">
        {sidebarContent}
      </aside>

      <main className="p-4 sm:p-6 lg:ml-64 lg:p-8 print:ml-0 print:p-0">
        <Outlet />
      </main>
    </div>
  )
}
