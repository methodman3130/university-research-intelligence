import { useCallback, useEffect, useMemo, useState } from "react"
import api, { errorMessage } from "../api/client"
import { useAuth } from "../auth/AuthContext"
import { Badge, Button, Card, EmptyState, ErrorNote, PageHeader, Skeleton } from "../components/ui"

const ROLES = ["RESEARCHER", "RESEARCH_ADMIN", "SYSTEM_ADMIN"]

function formatDate(value) {
  if (!value) return "—"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString()
}

export default function AdminUsers() {
  const { user } = useAuth()
  const [users, setUsers] = useState([])
  const [query, setQuery] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [busyId, setBusyId] = useState(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const response = await api.get("/api/admin/users", {
        params: query.trim() ? { q: query.trim() } : {},
      })
      setUsers(response.data)
    } catch (err) {
      setError(errorMessage(err, "Could not load users."))
    } finally {
      setLoading(false)
    }
  }, [query])

  useEffect(() => { loadUsers() }, [loadUsers])

  const summary = useMemo(() => ({
    total: users.length,
    active: users.filter(item => item.active).length,
    admins: users.filter(item => item.role === "SYSTEM_ADMIN").length,
  }), [users])

  async function updateUser(id, changes, message) {
    setBusyId(id)
    setError("")
    setNotice("")
    try {
      const response = await api.patch(`/api/admin/users/${id}`, changes)
      setUsers(current => current.map(item => item.id === id ? response.data : item))
      setNotice(message)
    } catch (err) {
      setError(errorMessage(err, "Could not update this user."))
    } finally {
      setBusyId(null)
    }
  }

  async function resetPassword(item) {
    const password = window.prompt(`Set a temporary password for ${item.email} (at least 8 characters):`)
    if (password === null) return
    if (password.length < 8) {
      setError("Temporary passwords must be at least 8 characters.")
      return
    }
    setBusyId(item.id)
    setError("")
    setNotice("")
    try {
      await api.put(`/api/admin/users/${item.id}/password`, { new_password: password })
      setNotice(`Password updated for ${item.email}.`)
    } catch (err) {
      setError(errorMessage(err, "Could not update this password."))
    } finally {
      setBusyId(null)
    }
  }

  async function deleteUser(item) {
    if (!window.confirm(`Delete the account for ${item.name} (${item.email})? This cannot be undone.`)) return
    setBusyId(item.id)
    setError("")
    setNotice("")
    try {
      await api.delete(`/api/admin/users/${item.id}`)
      setUsers(current => current.filter(row => row.id !== item.id))
      setNotice(`Deleted ${item.email}.`)
    } catch (err) {
      setError(errorMessage(err, "Could not delete this account."))
    } finally {
      setBusyId(null)
    }
  }

  if (user?.role !== "SYSTEM_ADMIN") {
    return (
      <div className="mx-auto max-w-3xl py-10">
        <ErrorNote>System administrator access is required to manage users.</ErrorNote>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="User management"
        subtitle="Manage account access, roles, and passwords."
      >
        <Button variant="secondary" onClick={loadUsers} disabled={loading}>Refresh</Button>
      </PageHeader>

      {error && <ErrorNote>{error}</ErrorNote>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          ["Accounts", summary.total],
          ["Active", summary.active],
          ["System admins", summary.admins],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-black text-slate-900">{value}</p>
          </Card>
        ))}
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div>
            <h2 className="font-bold text-slate-900">Accounts</h2>
            <p className="mt-0.5 text-xs text-slate-500">Up to 500 matching accounts.</p>
          </div>
          <input
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search name or email"
            aria-label="Search users"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm sm:w-72"
          />
        </div>

        {loading ? <div className="p-4"><Skeleton rows={3} /></div> :
          users.length === 0 ? <div className="p-4"><EmptyState title="No users found" /></div> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3">Last login</th>
                    <th className="px-4 py-3">Sign-in</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map(item => {
                    const self = item.id === user.id
                    const busy = busyId === item.id
                    return (
                      <tr key={item.id} className="align-top">
                        <td className="px-4 py-4">
                          <p className="font-semibold text-slate-900">{item.name}{self ? " (you)" : ""}</p>
                          <p className="text-xs text-slate-500">{item.email}</p>
                        </td>
                        <td className="px-4 py-4">
                          <select
                            value={item.role}
                            disabled={busy || self}
                            onChange={event => updateUser(item.id, { role: event.target.value }, `Role updated for ${item.email}.`)}
                            aria-label={`Role for ${item.email}`}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs disabled:bg-slate-100"
                          >
                            {ROLES.map(role => <option key={role}>{role}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-4">
                          <Badge tone={item.active ? "positive" : "critical"}>{item.active ? "Active" : "Inactive"}</Badge>
                        </td>
                        <td className="px-4 py-4 text-slate-600">{formatDate(item.created_at)}</td>
                        <td className="px-4 py-4 text-slate-600">{formatDate(item.last_login_at)}</td>
                        <td className="px-4 py-4 text-xs text-slate-600">{[item.has_password && "Password", item.has_google && "Google"].filter(Boolean).join(" + ") || "—"}</td>
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="secondary"
                              className="px-2.5 py-1.5 text-xs"
                              disabled={busy || self}
                              onClick={() => updateUser(item.id, { active: !item.active }, `${item.active ? "Deactivated" : "Activated"} ${item.email}.`)}
                            >
                              {item.active ? "Deactivate" : "Activate"}
                            </Button>
                            <Button
                              variant="secondary"
                              className="px-2.5 py-1.5 text-xs"
                              disabled={busy}
                              onClick={() => resetPassword(item)}
                            >Set password</Button>
                            <Button
                              variant="secondary"
                              className="border-red-200 px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50"
                              disabled={busy || self}
                              onClick={() => deleteUser(item)}
                            >Delete</Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
      </Card>
    </div>
  )
}
