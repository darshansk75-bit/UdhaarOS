import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { API_BASE, getGoogleAuthStatus, loginMerchant, registerMerchant } from '../lib/api'
import { saveLocalSession } from '../lib/localSession'

type AuthMode = 'open' | 'register'

interface FormErrors {
  shopName?: string
  email?: string
  upiId?: string
  secret?: string
  form?: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function deriveShopName(email: string): string {
  const localPart = email.split('@')[0]?.trim()
  if (!localPart) return 'Local Counter'
  return localPart
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

export default function Login() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [mode, setMode] = useState<AuthMode>('open')
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [shopName, setShopName] = useState('')
  const [email, setEmail] = useState('')
  const [upiId, setUpiId] = useState('')
  const [secret, setSecret] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [googleNotice, setGoogleNotice] = useState<string | null>(null)

  useEffect(() => {
    const token = searchParams.get('token')
    const id = searchParams.get('id')
    const cbShopName = searchParams.get('shopName')
    const cbEmail = searchParams.get('email')
    const cbUpiId = searchParams.get('upiId')
    const googleError = searchParams.get('googleError')

    if (token && cbShopName && cbEmail) {
      saveLocalSession({
        id: id || undefined,
        token,
        shopName: cbShopName,
        email: cbEmail,
        upiId: cbUpiId || `${cbEmail.split('@')[0]}@upi`,
        signedInAt: new Date().toISOString(),
      })
      navigate('/', { replace: true })
      return
    }

    if (googleError) {
      setGoogleNotice(googleError)
    }
  }, [navigate, searchParams])

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setErrors({})
    setGoogleNotice(null)
  }

  const validateForm = (): FormErrors => {
    const nextErrors: FormErrors = {}
    const trimmedEmail = email.trim()
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = 'Enter a valid shop email address.'
    }
    if (mode === 'open') {
      if (secret.trim().length < 4) {
        nextErrors.secret = 'Enter your 4-digit counter PIN or password.'
      }
    } else {
      if (!shopName.trim()) {
        nextErrors.shopName = 'Enter your shop name.'
      }
      const trimmedUpi = upiId.trim()
      if (!trimmedUpi || !trimmedUpi.includes('@')) {
        nextErrors.upiId = 'Enter a valid merchant UPI ID such as shop@upi.'
      }
      if (secret.trim().length < 4) {
        nextErrors.secret = 'Choose a password with at least 4 characters.'
      }
    }
    return nextErrors
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setGoogleNotice(null)
    const nextErrors = validateForm()
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const cleanEmail = email.trim()
    if (!isOnline) {
      saveLocalSession({
        shopName: mode === 'register' ? shopName.trim() : deriveShopName(cleanEmail),
        email: cleanEmail,
        upiId: mode === 'register' ? upiId.trim() : `${cleanEmail.split('@')[0]}@upi`,
        signedInAt: new Date().toISOString(),
      })
      navigate('/', { replace: true })
      return
    }

    setSubmitting(true)
    setErrors({})
    try {
      const result =
        mode === 'open'
          ? await loginMerchant({ email: cleanEmail, password: secret })
          : await registerMerchant({
              shopName: shopName.trim(),
              email: cleanEmail,
              upiId: upiId.trim(),
              password: secret,
            })

      saveLocalSession({
        id: result.merchant.id,
        token: result.token,
        shopName: result.merchant.shopName,
        email: result.merchant.email,
        upiId: result.merchant.upiId,
        signedInAt: new Date().toISOString(),
      })
      navigate('/', { replace: true })
    } catch (err) {
      const message =
        err instanceof TypeError
          ? 'Cannot reach the counter server on port 5000.'
          : err instanceof Error
            ? err.message
            : 'Unable to sign in right now.'
      setErrors({ form: message })
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogleSignIn = async () => {
    setGoogleNotice(null)
    setErrors((prev) => ({ ...prev, form: undefined }))
    if (!isOnline) {
      setGoogleNotice('Google Sign-In requires an active internet connection.')
      return
    }
    try {
      const status = await getGoogleAuthStatus()
      if (status.configured) {
        window.location.href = `${API_BASE}/auth/google`
        return
      }
      setGoogleNotice(
        'Google Sign-In is ready—add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env to enable it.',
      )
    } catch {
      setGoogleNotice('Start the backend server on port 5000 to use Google Sign-In.')
    }
  }

  const handleSampleCounter = () => {
    saveLocalSession({
      shopName: 'Shree Ganesh Kirana',
      email: 'counter@ganeshkirana.in',
      upiId: 'ganeshkirana@upi',
      signedInAt: new Date().toISOString(),
    })
    navigate('/', { replace: true })
  }

  const statusBadge = (
    <span className="inline-flex items-center gap-2 font-mono text-xs tracking-wider uppercase">
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-400'}`}
      />
      <span>{isOnline ? 'ONLINE' : 'OFFLINE READY'}</span>
    </span>
  )

  return (
    <main className="min-h-dvh grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] bg-paper text-ink">
      <header className="lg:hidden bg-ink text-paper border-b border-[#2A2926] px-5 py-3.5 flex items-center justify-between">
        <span className="font-mono text-xs font-semibold tracking-[0.16em] uppercase">
          UDHAAR OS
        </span>
        {statusBadge}
      </header>

      <section className="hidden lg:flex flex-col justify-between bg-ink text-paper border-r border-[#2A2926]">
        <div className="px-10 py-6 border-b border-[#2A2926] flex items-center justify-between">
          <span className="font-mono text-xs font-semibold tracking-[0.16em] uppercase">
            UDHAAR OS
          </span>
          {statusBadge}
        </div>

        <div className="px-10 py-12 flex-1 flex flex-col justify-center gap-8 max-w-2xl">
          <h1 className="text-4xl xl:text-[2.75rem] font-semibold leading-[1.08] tracking-[-0.03em] text-paper">
            Counter credit &amp; stock, built for zero signal.
          </h1>

          <div className="border border-[#2A2926] bg-[#1A1917] rounded-md overflow-hidden font-mono tabular-nums text-sm">
            <div className="px-4 py-2.5 border-b border-[#2A2926] flex items-center justify-between text-[11px] tracking-[0.12em] uppercase text-[#9E998E]">
              <span>COUNTER PREVIEW</span>
              <span>LEDGER SLIP</span>
            </div>
            <div className="divide-y divide-[#2A2926]">
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-paper">Ramesh K.</span>
                <span className="text-paper font-medium">+₹420.00</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-paper">Sona Masoori</span>
                <span className="text-[#C7C2B6]">-2 kg</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between text-[#9E998E]">
                <span>Outbox:</span>
                <span>0 pending</span>
              </div>
            </div>
          </div>
        </div>

        <footer className="px-10 py-5 border-t border-[#2A2926] font-mono text-[11px] tracking-[0.12em] text-[#8A857B] uppercase">
          LOCAL-FIRST ENGINE • INDEXEDDB • ZERO DUPLICATE SYNC
        </footer>
      </section>

      <section className="flex flex-col justify-center px-5 py-8 sm:px-10 lg:px-12 xl:px-16 bg-paper lg:border-l lg:border-border">
        <div className="w-full max-w-md mx-auto">
          <div className="mb-6">
            <p className="font-mono text-[11px] tracking-[0.14em] uppercase text-muted mb-2">
              COUNTER ACCESS
            </p>
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
              {mode === 'open' ? 'Open Counter' : 'Register Shop'}
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Counter access mode"
            className="grid grid-cols-2 p-1 bg-surface border border-border rounded-md mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'open'}
              onClick={() => switchMode('open')}
              className={`min-h-11 px-3 text-sm font-medium rounded-[4px] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer ${
                mode === 'open'
                  ? 'bg-ink text-paper'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Open Counter
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`min-h-11 px-3 text-sm font-medium rounded-[4px] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer ${
                mode === 'register'
                  ? 'bg-ink text-paper'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Register Shop
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="shop-name"
                  className="block text-xs font-medium text-ink mb-1.5"
                >
                  Shop Name
                </label>
                <input
                  id="shop-name"
                  name="shopName"
                  type="text"
                  autoComplete="organization"
                  placeholder="Shree Ganesh Kirana"
                  value={shopName}
                  onChange={(e) => {
                    setShopName(e.target.value)
                    if (errors.shopName) setErrors((prev) => ({ ...prev, shopName: undefined }))
                  }}
                  aria-invalid={Boolean(errors.shopName)}
                  className="w-full min-h-11 px-3.5 bg-surface border border-border rounded-md text-sm text-ink placeholder:text-muted/70 transition-colors duration-150 ease-out focus:outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-accent/30"
                />
                {errors.shopName && (
                  <p role="alert" className="mt-1.5 text-xs text-accent">
                    {errors.shopName}
                  </p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="shop-email"
                className="block text-xs font-medium text-ink mb-1.5"
              >
                Shop Email
              </label>
              <input
                id="shop-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="owner@kirana.in"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }))
                }}
                aria-invalid={Boolean(errors.email)}
                className="w-full min-h-11 px-3.5 bg-surface border border-border rounded-md text-sm text-ink placeholder:text-muted/70 transition-colors duration-150 ease-out focus:outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-accent/30"
              />
              {errors.email && (
                <p role="alert" className="mt-1.5 text-xs text-accent">
                  {errors.email}
                </p>
              )}
            </div>

            {mode === 'register' && (
              <div>
                <label
                  htmlFor="merchant-upi"
                  className="block text-xs font-medium text-ink mb-1.5"
                >
                  Merchant UPI ID
                </label>
                <input
                  id="merchant-upi"
                  name="upiId"
                  type="text"
                  autoComplete="off"
                  placeholder="shop@upi"
                  value={upiId}
                  onChange={(e) => {
                    setUpiId(e.target.value)
                    if (errors.upiId) setErrors((prev) => ({ ...prev, upiId: undefined }))
                  }}
                  aria-invalid={Boolean(errors.upiId)}
                  className="w-full min-h-11 px-3.5 bg-surface border border-border rounded-md text-sm font-mono text-ink placeholder:text-muted/70 transition-colors duration-150 ease-out focus:outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-accent/30"
                />
                {errors.upiId && (
                  <p role="alert" className="mt-1.5 text-xs text-accent">
                    {errors.upiId}
                  </p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="counter-secret"
                className="block text-xs font-medium text-ink mb-1.5"
              >
                {mode === 'open' ? '4-Digit Counter PIN / Password' : 'Password'}
              </label>
              <input
                id="counter-secret"
                name="secret"
                type="password"
                autoComplete={mode === 'open' ? 'current-password' : 'new-password'}
                placeholder={mode === 'open' ? '••••' : 'Minimum 4 characters'}
                value={secret}
                onChange={(e) => {
                  setSecret(e.target.value)
                  if (errors.secret) setErrors((prev) => ({ ...prev, secret: undefined }))
                }}
                aria-invalid={Boolean(errors.secret)}
                className="w-full min-h-11 px-3.5 bg-surface border border-border rounded-md text-sm text-ink placeholder:text-muted/70 transition-colors duration-150 ease-out focus:outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-accent/30"
              />
              {errors.secret && (
                <p role="alert" className="mt-1.5 text-xs text-accent">
                  {errors.secret}
                </p>
              )}
            </div>

            {errors.form && (
              <p role="alert" className="text-xs text-accent">
                {errors.form}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-11 px-4 bg-accent text-white text-sm font-medium rounded-md transition-colors duration-150 ease-out hover:bg-[#BF3D0B] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper cursor-pointer"
            >
              {submitting
                ? mode === 'open'
                  ? 'Opening Counter...'
                  : 'Creating Counter...'
                : mode === 'open'
                  ? 'Open Counter'
                  : 'Create Local Counter'}
            </button>
          </form>

          <div className="my-6 border-t border-border" />

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="w-full min-h-11 px-4 bg-surface border border-border text-ink text-sm font-medium rounded-md inline-flex items-center justify-center gap-2.5 transition-colors duration-150 ease-out hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper cursor-pointer"
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                className="shrink-0"
              >
                <path
                  fill="currentColor"
                  d="M21.8 10.2h-9.6v3.9h5.5c-.2 1.3-1 2.4-2.1 3.1v2.6h3.4c2-1.8 3.1-4.5 3.1-7.7 0-.7-.1-1.3-.3-1.9Z"
                />
                <path
                  fill="currentColor"
                  d="M12.2 22c2.8 0 5.2-.9 6.9-2.5l-3.4-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.9v2.7C4.6 19.7 8.1 22 12.2 22Z"
                />
                <path
                  fill="currentColor"
                  d="M6.4 13.6c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V6.9H2.9C2.3 8.2 2 9.8 2 11.6s.3 3.4.9 4.7l3.5-2.7Z"
                />
                <path
                  fill="currentColor"
                  d="M12.2 5.3c1.5 0 2.9.5 4 1.6l3-3C17.4 2.2 15 1.2 12.2 1.2 8.1 1.2 4.6 3.5 2.9 6.9l3.5 2.7c.8-2.5 3.1-4.3 5.8-4.3Z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            {googleNotice && (
              <p role="status" className="text-xs text-muted">
                {googleNotice}
              </p>
            )}

            <button
              type="button"
              onClick={handleSampleCounter}
              className="w-full min-h-11 px-4 bg-surface border border-border text-ink text-sm font-medium rounded-md transition-colors duration-150 ease-out hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper cursor-pointer"
            >
              Continue with Sample Counter
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}
