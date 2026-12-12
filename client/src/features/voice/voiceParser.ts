import type { Customer, Product } from '../../types/contract'

export interface VoiceParseResult {
  customerId?: string
  productId?: string
  qty: number
  rawTranscript: string
}

const KEYWORD_MAP: Record<string, string> = {
  akki: 'rice',
  ಅಕ್ಕಿ: 'rice',
  chawal: 'rice',
  चावल: 'rice',
  bele: 'dal',
  ಬೇಳೆ: 'dal',
  dal: 'dal',
  दाल: 'dal',
  enne: 'oil',
  ಎಣ್ಣೆ: 'oil',
  tel: 'oil',
  तेल: 'oil',
  sakkare: 'sugar',
  ಸಕ್ಕರೆ: 'sugar',
  cheeni: 'sugar',
  चीनी: 'sugar',
  chaha: 'tea',
  ಚಹಾ: 'tea',
  chai: 'tea',
  चाय: 'tea',
  hittu: 'atta',
  ಹಿಟ್ಟು: 'atta',
  atta: 'atta',
  आटा: 'atta',
  uppu: 'salt',
  ಉಪ್ಪು: 'salt',
  namak: 'salt',
  नमक: 'salt',
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  ಒಂದು: 1,
  ek: 1,
  two: 2,
  ಎರಡು: 2,
  do: 2,
  three: 3,
  ಮೂರು: 3,
  teen: 3,
  four: 4,
  ನಾಲ್ಕು: 4,
  char: 4,
  five: 5,
  ಐದು: 5,
  paanch: 5,
}

export function parseVoiceOrder(
  transcript: string,
  customers: Customer[],
  products: Product[],
): VoiceParseResult {
  const normalized = transcript.trim().toLowerCase()
  const tokens = normalized.split(/\s+/).filter(Boolean)

  let qty = 1
  const digitMatch = normalized.match(/\b(\d+)\b/)
  if (digitMatch) {
    qty = Math.max(1, Number(digitMatch[1]))
  } else {
    for (const token of tokens) {
      if (token in NUMBER_WORDS) {
        qty = NUMBER_WORDS[token]
        break
      }
    }
  }

  const expandedTokens = tokens.map((token) => KEYWORD_MAP[token] || token)
  const searchTerms = Array.from(new Set([...tokens, ...expandedTokens]))

  let customerId: string | undefined
  for (const customer of customers) {
    const lowerName = customer.name.toLowerCase()
    if (
      normalized.includes(lowerName) ||
      searchTerms.some((term) => term.length >= 2 && lowerName.includes(term))
    ) {
      customerId = customer.id
      break
    }
  }

  let productId: string | undefined
  for (const product of products) {
    const lowerName = product.name.toLowerCase()
    if (
      normalized.includes(lowerName) ||
      searchTerms.some((term) => term.length >= 2 && lowerName.includes(term))
    ) {
      productId = product.id
      break
    }
  }

  return {
    customerId,
    productId,
    qty,
    rawTranscript: transcript,
  }
}
