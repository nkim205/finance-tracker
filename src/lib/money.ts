/** Parse a dollar string like "1,234.56" or "$12" into integer cents. Returns null if invalid. */
export function toCents(input: string | number): number | null {
  const s = String(input).replace(/[$,\s]/g, '')
  if (!/^-?\d*\.?\d*$/.test(s) || s === '' || s === '-' || s === '.') return null
  return Math.round(Number(`${s}e2`)) // "e2" shifts the decimal point exactly (avoids 1.005 * 100 float error)
}

const full = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

export function formatCents(cents: number, opts: { whole?: boolean } = {}): string {
  return (opts.whole ? whole : full).format(cents / 100)
}

/** Flip the sign of an amount being typed (phone number pads have no minus key). */
export function toggleSign(input: string): string {
  const s = input.trim()
  return s.startsWith('-') ? s.slice(1) : `-${s}`
}

/** Cents -> plain "12.34" string for form inputs. */
export function centsToInput(cents: number | null | undefined): string {
  return cents == null ? '' : (cents / 100).toFixed(2)
}
