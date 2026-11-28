export function parseAmount(value: string, decimals: number): bigint {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) throw new Error('Unsupported token decimals')
  const normalized = value.trim().replace(',', '.')
  if (!/^\d+(?:\.\d*)?$/.test(normalized)) throw new Error('Enter a positive token amount')
  const [whole, fraction = ''] = normalized.split('.')
  if (fraction.length > decimals) throw new Error(`Use at most ${decimals} decimal places`)
  const scale = 10n ** BigInt(decimals)
  const fractional = fraction.padEnd(decimals, '0')
  const amount = BigInt(whole) * scale + BigInt(fractional || '0')
  if (amount === 0n) throw new Error('Enter an amount greater than zero')
  return amount
}

export function formatAmount(value: bigint, decimals: number, maxFractionDigits = 4): string {
  const scale = 10n ** BigInt(decimals)
  const whole = value / scale
  if (decimals === 0 || maxFractionDigits === 0) return whole.toString()
  const fraction = (value % scale).toString().padStart(decimals, '0').slice(0, maxFractionDigits).replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole.toString()
}
