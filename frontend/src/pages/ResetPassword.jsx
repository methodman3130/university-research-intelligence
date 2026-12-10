import { useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { errorMessage } from "../api/client"
import api from "../api/client"
import Logo from "../components/Logo"
import { Button, Card } from "../components/ui"

export default function ResetPassword() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get("token") || ""
  const navigate = useNavigate()

  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError("")

    if (password !== confirm) {
      setError("Those passwords don't match.")
      return
    }

    setSubmitting(true)
    try {
      await api.post("/api/auth/password/reset", { token, new_password: password })
      setDone(true)
      // A short pause so the success message is actually readable
      // before the page moves on, rather than flashing past it.
      setTimeout(() => navigate("/login", { replace: true }), 2000)
    } catch (err) {
      setError(errorMessage(err, "Couldn't reset your password. The link may have expired."))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-sm p-8">
        <Logo size={48} className="mb-4" />
        <p className="text-xs font-bold uppercase tracking-widest text-uc-700">
          University Research Office
        </p>
        <h1 className="mt-2 text-2xl font-black text-slate-900">Choose a new password</h1>

        {!token && (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-800">
              This link is missing its reset token. Request a new one from the sign-in page.
            </p>
          </div>
        )}

        {token && done && (
          <div className="mt-6 rounded-xl border border-uc-200 bg-uc-50 p-4">
            <p className="text-sm text-uc-900">Password updated. Taking you to sign in…</p>
          </div>
        )}

        {token && !done && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <input
              type="password"
              required
              minLength={8}
              autoFocus
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="New password (min. 8 characters)"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-uc-600 focus:ring-2 focus:ring-uc-100"
            />
            <input
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder="Confirm new password"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-uc-600 focus:ring-2 focus:ring-uc-100"
            />

            {error && <p className="text-sm text-red-600">{error}</p>}

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? "Updating…" : "Update password"}
            </Button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-600">
          <Link to="/login" className="font-semibold text-uc-700 hover:underline">
            Back to sign in
          </Link>
        </p>
      </Card>
    </div>
  )
}
