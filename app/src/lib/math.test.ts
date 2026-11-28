import { describe, expect, it } from 'vitest'
import { previewAssets, previewShares, withSlippageFloor } from './math'

describe('vault share math', () => {
  it('creates shares at the initial asset and share decimal ratio', () => {
    expect(previewShares(2_500_000n, 0n, 0n, 6, 6)).toBe(2_500_000n)
    expect(previewShares(2_500_000n, 0n, 0n, 6, 9)).toBe(2_500_000_000n)
  })

  it('prices deposits and withdrawals from the live vault ratio', () => {
    expect(previewShares(25n, 100n, 200n, 0, 0)).toBe(50n)
    expect(previewAssets(50n, 100n, 200n)).toBe(25n)
  })

  it('rounds slippage minimums down', () => {
    expect(withSlippageFloor(10_000n)).toBe(9_900n)
    expect(withSlippageFloor(7n)).toBe(6n)
    expect(() => withSlippageFloor(1n, 10_000)).toThrow()
  })
})
