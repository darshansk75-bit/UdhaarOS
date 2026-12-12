import { useState } from 'react'
import { Lock } from 'lucide-react'
import { usePrivacySettings, verifyAppPin } from '../features/privacy/pinCrypto'

interface PinLockProps {
  locked: boolean
  onUnlock: () => void
}

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Del']

export default function PinLock({ locked, onUnlock }: PinLockProps) {
  const { hasPin } = usePrivacySettings()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!locked || !hasPin) return null

  const handleKey = async (key: string) => {
    setError(null)
    if (key === 'Clear') {
      setPin('')
      return
    }
    if (key === 'Del') {
      setPin((prev) => prev.slice(0, -1))
      return
    }
    if (pin.length >= 4) return

    const next = `${pin}${key}`
    setPin(next)

    if (next.length === 4) {
      const valid = await verifyAppPin(next)
      if (valid) {
        setPin('')
        onUnlock()
      } else {
        setPin('')
        setError('Incorrect 4-digit counter PIN.')
      }
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Counter PIN lock"
      className="fixed inset-0 z-50 bg-paper text-ink flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xs border border-border bg-surface rounded-md p-6 space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto h-10 w-10 border border-border bg-paper rounded-md inline-flex items-center justify-center">
            <Lock className="h-4 w-4 text-ink" />
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
            COUNTER LOCKED
          </p>
          <h2 className="text-lg font-semibold tracking-[-0.02em]">Enter 4-Digit PIN</h2>
        </div>

        <div className="flex justify-center gap-3 py-1" aria-label="PIN progress">
          {[0, 1, 2, 3].map((index) => (
            <span
              key={index}
              className={`h-3 w-3 rounded-full border border-ink ${
                index < pin.length ? 'bg-ink' : 'bg-transparent'
              }`}
            />
          ))}
        </div>

        {error && (
          <p role="alert" className="text-center text-xs text-accent">
            {error}
          </p>
        )}

        <div className="grid grid-cols-3 gap-2">
          {KEYPAD.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => void handleKey(key)}
              className="min-h-12 border border-border bg-paper rounded-md font-mono text-sm font-medium text-ink hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
            >
              {key}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
