import { useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { parseVoiceOrder, type VoiceParseResult } from './voiceParser'
import type { Customer, Product } from '../../types/contract'

interface VoiceEntryButtonProps {
  customers: Customer[]
  products: Product[]
  onParsed: (result: VoiceParseResult) => void
}

type SpeechLang = 'kn-IN' | 'hi-IN' | 'en-IN'

interface BrowserSpeechRecognition {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition

const LANG_OPTIONS: Array<{ code: SpeechLang; label: string }> = [
  { code: 'kn-IN', label: 'ಕನ್ನಡ' },
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'en-IN', label: 'EN' },
]

export default function VoiceEntryButton({
  customers,
  products,
  onParsed,
}: VoiceEntryButtonProps) {
  const [lang, setLang] = useState<SpeechLang>('en-IN')
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)

  const getSpeechCtor = (): SpeechRecognitionCtor | null => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor
      webkitSpeechRecognition?: SpeechRecognitionCtor
    }
    return win.SpeechRecognition || win.webkitSpeechRecognition || null
  }

  const handleToggle = () => {
    setNotice(null)
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop()
      setListening(false)
      return
    }

    const Ctor = getSpeechCtor()
    if (!Ctor) {
      setNotice('Voice input requires Chrome or Edge with speech service; enter items below.')
      return
    }

    const recognition = new Ctor()
    recognition.lang = lang
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    recognitionRef.current = recognition

    recognition.onresult = (event) => {
      let transcript = ''
      let isFinal = false
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i]
        transcript += result[0]?.transcript || ''
        if (result.isFinal) isFinal = true
      }
      setInterim(transcript)
      if (isFinal && transcript.trim()) {
        onParsed(parseVoiceOrder(transcript, customers, products))
      }
    }

    recognition.onerror = () => {
      setListening(false)
      setNotice('Voice input requires Chrome or Edge with speech service; enter items below.')
    }

    recognition.onend = () => {
      setListening(false)
    }

    setInterim('')
    setListening(true)
    recognition.start()
  }

  return (
    <div className="border border-border bg-paper rounded-md p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleToggle}
          className={`min-h-11 px-3.5 rounded-md inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider border transition-colors duration-150 ease-out cursor-pointer ${
            listening
              ? 'bg-accent text-white border-accent'
              : 'bg-surface text-ink border-border hover:border-ink'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span>{listening ? 'Listening...' : 'Voice Entry'}</span>
        </button>

        <div className="inline-flex border border-border bg-surface rounded-md p-0.5">
          {LANG_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => setLang(opt.code)}
              className={`min-h-9 px-2.5 text-xs font-mono rounded-[4px] cursor-pointer ${
                lang === opt.code ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {interim && (
        <p className="font-mono text-xs text-ink border-t border-border pt-2">
          “{interim}”
        </p>
      )}

      {notice && (
        <p role="status" className="text-xs text-muted">
          {notice}
        </p>
      )}
    </div>
  )
}
