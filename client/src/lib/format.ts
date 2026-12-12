export function formatINR(amount: number): string {
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
  return `₹${formatted}`
}

export function maskPhone(phone: string, shouldMask: boolean): string {
  if (!shouldMask) return phone
  const digits = phone.replace(/\D/g, '')
  if (digits.length <= 4) return phone
  return `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}`
}

export function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}
