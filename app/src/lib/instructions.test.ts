import { Keypair, PublicKey } from '@solana/web3.js'
import { describe, expect, it } from 'vitest'
import { PROGRAM_ID } from '../config'
import { deriveVaultAddresses, encodeU64, makeDepositInstructions, makeInitializeUserInstruction, makeWithdrawInstructions } from './instructions'

describe('vault instructions', () => {
  const owner = Keypair.generate().publicKey
  const { config, shareMint, userPosition } = deriveVaultAddresses(owner)
  const assetMint = Keypair.generate().publicKey
  const vaultTokenAccount = Keypair.generate().publicKey

  it('derives the config, share mint and user position addresses', () => {
    expect(deriveVaultAddresses().config).toEqual(config)
    expect(userPosition).toBeInstanceOf(PublicKey)
    expect(config).not.toEqual(shareMint)
  })

  it('encodes u64 arguments in little-endian order', () => {
    expect(encodeU64(513n).toString('hex')).toBe('0102000000000000')
    expect(() => encodeU64(-1n)).toThrow()
  })

  it('builds initialization, deposit and withdraw instructions for the vault program', () => {
    const initialize = makeInitializeUserInstruction(owner, config, shareMint, userPosition!)
    const deposit = makeDepositInstructions(owner, { config, assetMint, vaultTokenAccount, shareMint, userPosition: userPosition!, amount: 25n, minimumShares: 24n })
    const withdraw = makeWithdrawInstructions(owner, { config, assetMint, vaultTokenAccount, shareMint, userPosition: userPosition!, shares: 10n, minimumAssets: 9n })

    expect(initialize.programId).toEqual(PROGRAM_ID)
    expect(initialize.data.length).toBe(8)
    expect(deposit).toHaveLength(2)
    expect(deposit[1].data.length).toBe(24)
    expect(deposit[1].data.subarray(8).toString('hex')).toBe('19000000000000001800000000000000')
    expect(withdraw[1].data.length).toBe(24)
    expect(withdraw[1].data.subarray(8).toString('hex')).toBe('0a000000000000000900000000000000')
    expect(deposit[1].programId).toEqual(PROGRAM_ID)
    expect(withdraw[1].programId).toEqual(PROGRAM_ID)
  })
})
