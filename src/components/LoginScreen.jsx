import { useState } from 'react'
import { Eye, EyeOff, KeyRound, Loader2, LogIn, UserRound } from 'lucide-react'

export default function LoginScreen({ onLogin, notice = '' }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    if (!username.trim() || !password) {
      setError('Enter both your username and password.')
      return
    }

    setIsSubmitting(true)
    try {
      await onLogin({ username: username.trim(), password })
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : 'Unable to sign in. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(56,189,248,0.16), transparent 42%), radial-gradient(circle at 82% 72%, rgba(0,120,212,0.18), transparent 45%)',
        }}
        aria-hidden="true"
      />

      <section className="relative w-full max-w-md animate-rise rounded-2xl border border-scada-border bg-scada-sidebar/95 p-6 shadow-panel backdrop-blur-xl sm:p-8">
        <div className="flex flex-col items-center text-center">
          <img
            src="/brand/scgjwd-logo-white.png"
            alt="SCG JWD Logistics"
            className="h-10 w-auto max-w-[210px] object-contain"
          />
          <span className="mt-3 inline-flex items-center rounded border border-sky-800 bg-sky-950/60 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-sky-400">
            Cold Storage SCADA
          </span>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-100">
            Sign in to your account
          </h1>
          <p className="mt-1 text-[11px] text-slate-400">
            Access the Pacific Cold Chain monitoring dashboard
          </p>
        </div>

        {notice && (
          <p
            role="status"
            className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200"
          >
            {notice}
          </p>
        )}

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <label className="block">
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              Username
            </span>
            <span className="relative block">
              <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400" />
              <input
                type="text"
                name="username"
                autoComplete="username"
                autoFocus
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                disabled={isSubmitting}
                placeholder="Enter your username"
                className="h-11 w-full rounded-lg border border-scada-border bg-scada-card py-2 pl-10 pr-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20 disabled:opacity-60"
              />
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              Password
            </span>
            <span className="relative block">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={isSubmitting}
                placeholder="Enter your password"
                className="h-11 w-full rounded-lg border border-scada-border bg-scada-card py-2 pl-10 pr-11 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-slate-400 transition hover:bg-scada-border hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </span>
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-[11px] leading-relaxed text-red-200"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !username.trim() || !password}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white shadow-lg shadow-blue-950/40 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in…
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                Sign in
              </>
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-[9px] text-slate-500">
          © 2026 Dixell(Asia) Co.,Ltd
        </p>
      </section>
    </main>
  )
}
