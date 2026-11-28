export function previewShares(amount: bigint, assets: bigint, supply: bigint, assetDecimals: number, shareDecimals: number): bigint {
  if (amount <= 0n) return 0n
  if (supply === 0n) {
    if (assets !== 0n) return 0n
    return amount * 10n ** BigInt(shareDecimals) / 10n ** BigInt(assetDecimals)
  }
  if (assets <= 0n) return 0n
  return amount * supply / assets
}

export function previewAssets(shares: bigint, assets: bigint, supply: bigint): bigint {
  if (shares <= 0n || assets <= 0n || supply <= 0n) return 0n
  return shares * assets / supply
}

export function withSlippageFloor(amount: bigint, slippageBps = 100): bigint {
  if (slippageBps < 0 || slippageBps >= 10_000) throw new Error('Invalid slippage')
  return amount * BigInt(10_000 - slippageBps) / 10_000n
}
