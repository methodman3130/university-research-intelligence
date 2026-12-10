import { useEffect, useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { errorMessage, warmBackend } from "../api/client"
import { useAuth } from "../auth/AuthContext"
import GoogleButton from "../auth/GoogleButton"
import Logo from "../components/Logo"
import { Button, Card } from "../components/ui"

// Mirrors Login's cold-start hint -- the backend sleeps when idle, and a
// bare spinner during a ~37s wake leaves someone registering for the
// first time assuming the page has frozen rather than that the server is
// just starting up.
const WAKE_HINT_AFTER_MS = 4000

export default function Register() {
  const { register, loginWithGoogle } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [waking, setWaking] = useState(false)
  const wakeTimer = useRef(null)

  // Warm the API before the user finishes typing. Login already pinged
  // /health on mount; Register did not, so the first signup after an
  // idle period waited out the whole cold start on the submit itself.
  useEffect(() => {
    warmBackend()
    return () => clearTimeout(wakeTimer.current)
  }, [])

  function startSubmit() {
    setError("")
    setSubmitting(true)
    wakeTimer.current = setTimeout(() => setWaking(true), WAKE_HINT_AFTER_MS)
  }

  function endSubmit() {
    clearTimeout(wakeTimer.current)
    setWaking(false)
    setSubmitting(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    startSubmit()
    try {
      await register(name, email, password)
      navigate("/", { replace: true })
    } catch (err) {
      setError(errorMessage(err, "Couldn't register. Please try again."))
    } finally {
      endSubmit()
    }
  }

  async function handleGoogleCredential(credential) {
    startSubmit()
    try {
      await loginWithGoogle(credential)
      navigate("/", { replace: true })
    } catch (err) {
      setError(errorMessage(err, "Google sign-in failed. Please try again."))
    } finally {
      endSubmit()
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-sm p-8">
        <Logo size={48} className="mb-4" />
        <p className="text-xs font-bold uppercase tracking-widest text-uc-700">
          University Research Office
        </p>
        <h1 className="mt-2 text-2xl font-black text-slate-900">Create an account</h1>

        <div className="mt-6">
          <GoogleButton onCredential={handleGoogleCredential} />
        </div>

        <div className="my-6 flex items-center gap-3 text-xs font-semibold uppercase text-slate-400">
          <div className="h-px flex-1 bg-slate-200" />
          or
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            required
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Full name"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-uc-600 focus:ring-2 focus:ring-uc-100"
          />
          <input
            type="email"
            required
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Email"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-uc-600 focus:ring-2 focus:ring-uc-100"
          />
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Password (min. 8 characters)"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-uc-600 focus:ring-2 focus:ring-uc-100"
          />

          {error && <p className="text-sm text-red-600">{error}</p>}

          {waking && !error && (
            <p className="text-sm text-slate-500">
              Waking up the server — this can take up to a minute on the
              first sign-in of the day.
            </p>
          )}

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? "Creating account…" : "Register"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-uc-700 hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  )
}
