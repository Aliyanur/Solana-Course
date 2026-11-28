import { describe, expect, it } from 'vitest'
import { formatAmount, parseAmount } from './amount'

describe('token amount conversion', () => {
  it('parses decimal values without floating point math', () => {
    expect(parseAmount('1.25', 6)).toBe(1_250_000n)
    expect(parseAmount('0,000001', 6)).toBe(1n)
  })

  it('formats token values for the interface', () => {
    expect(formatAmount(1_250_000n, 6)).toBe('1.25')
    expect(formatAmount(1n, 6)).toBe('0')
  })

  it('rejects zero, invalid text and unsupported precision', () => {
    expect(() => parseAmount('0', 6)).toThrow()
    expect(() => parseAmount('1.0000001', 6)).toThrow()
    expect(() => parseAmount('-1', 6)).toThrow()
  })
})
