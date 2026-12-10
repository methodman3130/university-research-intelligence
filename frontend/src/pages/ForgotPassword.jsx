import { useState } from "react"
import { Link } from "react-router-dom"
import { errorMessage } from "../api/client"
import api from "../api/client"
import Logo from "../components/Logo"
import { Button, Card } from "../components/ui"

export default function ForgotPassword() {
  const [email, setEmail] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  // The backend always returns the same generic message whether or not
  // the email is registered (see docs/AUTH.md) -- this page shows
  // exactly that message and nothing that would tell the person
  // otherwise. dev_reset_link only appears on a development server
  // with no email provider configured; it is never sent in production.
  const [result, setResult] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setError("")
    setSubmitting(true)
    try {
      const { data } = await api.post("/api/auth/password/forgot", { email })
      setResult(data)
    } catch (err) {
      setError(errorMessage(err, "Couldn't send a reset link. Please try again."))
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
        <h1 className="mt-2 text-2xl font-black text-slate-900">Reset your password</h1>
        <p className="mt-2 text-sm text-slate-600">
          Enter your account email and we'll send you a link to choose a new password.
        </p>

        {result ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-uc-200 bg-uc-50 p-4">
              <p className="text-sm text-uc-900">{result.message}</p>
            </div>

            {result.dev_reset_link && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
                  Development only — no email provider configured
                </p>
                <p className="mt-2 break-all text-sm">
                  <a href={result.dev_reset_link} className="font-semibold text-uc-800 hover:underline">
                    {result.dev_reset_link}
                  </a>
                </p>
              </div>
            )}

            <Link to="/login" className="block text-center text-sm font-semibold text-uc-700 hover:underline">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <input
              type="email"
              required
              autoFocus
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-uc-600 focus:ring-2 focus:ring-uc-100"
            />

            {error && <p className="text-sm text-red-600">{error}</p>}

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? "Sending…" : "Send reset link"}
            </Button>

            <Link to="/login" className="block text-center text-sm font-semibold text-uc-700 hover:underline">
              Back to sign in
            </Link>
          </form>
        )}
      </Card>
    </div>
  )
}
