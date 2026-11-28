import { Buffer } from 'buffer'
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID, createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from '@solana/spl-token'
import { PublicKey, SYSVAR_RENT_PUBKEY, SystemProgram, TransactionInstruction } from '@solana/web3.js'
import { PROGRAM_ID } from '../config'

const INITIALIZE_USER = Buffer.from([111, 17, 185, 250, 60, 122, 38, 254])
const DEPOSIT = Buffer.from([242, 35, 198, 137, 82, 225, 242, 182])
const WITHDRAW = Buffer.from([183, 18, 70, 156, 148, 109, 161, 34])

export function deriveVaultAddresses(owner?: PublicKey) {
  const [config] = PublicKey.findProgramAddressSync([Buffer.from('config')], PROGRAM_ID)
  const [shareMint] = PublicKey.findProgramAddressSync([Buffer.from('share-mint')], PROGRAM_ID)
  const userPosition = owner
    ? PublicKey.findProgramAddressSync([Buffer.from('user'), config.toBuffer(), owner.toBuffer()], PROGRAM_ID)[0]
    : null
  return { config, shareMint, userPosition }
}

export function encodeU64(value: bigint): Buffer {
  if (value < 0n || value > 18_446_744_073_709_551_615n) throw new Error('Amount is outside u64 range')
  const data = Buffer.alloc(8)
  data.writeBigUInt64LE(value)
  return data
}

export function makeInitializeUserInstruction(owner: PublicKey, config: PublicKey, shareMint: PublicKey, userPosition: PublicKey) {
  const shareAccount = getAssociatedTokenAddressSync(shareMint, owner)
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: config, isSigner: false, isWritable: false },
      { pubkey: shareMint, isSigner: false, isWritable: false },
      { pubkey: owner, isSigner: true, isWritable: true },
      { pubkey: userPosition, isSigner: false, isWritable: true },
      { pubkey: shareAccount, isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false }
    ],
    data: INITIALIZE_USER
  })
}

function encodeVaultAction(discriminator: Buffer, amount: bigint, minimum: bigint): Buffer {
  return Buffer.concat([discriminator, encodeU64(amount), encodeU64(minimum)])
}

export function makeDepositInstructions(owner: PublicKey, accounts: {
  config: PublicKey
  assetMint: PublicKey
  vaultTokenAccount: PublicKey
  shareMint: PublicKey
  userPosition: PublicKey
  amount: bigint
  minimumShares: bigint
}) {
  const userAssetAccount = getAssociatedTokenAddressSync(accounts.assetMint, owner)
  const userShareAccount = getAssociatedTokenAddressSync(accounts.shareMint, owner)
  const createAssetAccount = createAssociatedTokenAccountIdempotentInstruction(owner, userAssetAccount, owner, accounts.assetMint)
  const deposit = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: accounts.config, isSigner: false, isWritable: false },
      { pubkey: accounts.assetMint, isSigner: false, isWritable: false },
      { pubkey: accounts.vaultTokenAccount, isSigner: false, isWritable: true },
      { pubkey: accounts.shareMint, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: false },
      { pubkey: userAssetAccount, isSigner: false, isWritable: true },
      { pubkey: accounts.userPosition, isSigner: false, isWritable: true },
      { pubkey: userShareAccount, isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }
    ],
    data: encodeVaultAction(DEPOSIT, accounts.amount, accounts.minimumShares)
  })
  return [createAssetAccount, deposit]
}

export function makeWithdrawInstructions(owner: PublicKey, accounts: {
  config: PublicKey
  assetMint: PublicKey
  vaultTokenAccount: PublicKey
  shareMint: PublicKey
  userPosition: PublicKey
  shares: bigint
  minimumAssets: bigint
}) {
  const userShareAccount = getAssociatedTokenAddressSync(accounts.shareMint, owner)
  const userAssetAccount = getAssociatedTokenAddressSync(accounts.assetMint, owner)
  const createAssetAccount = createAssociatedTokenAccountIdempotentInstruction(owner, userAssetAccount, owner, accounts.assetMint)
  const withdraw = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: accounts.config, isSigner: false, isWritable: false },
      { pubkey: accounts.assetMint, isSigner: false, isWritable: false },
      { pubkey: accounts.vaultTokenAccount, isSigner: false, isWritable: true },
      { pubkey: accounts.shareMint, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: false },
      { pubkey: userShareAccount, isSigner: false, isWritable: true },
      { pubkey: userAssetAccount, isSigner: false, isWritable: true },
      { pubkey: accounts.userPosition, isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }
    ],
    data: encodeVaultAction(WITHDRAW, accounts.shares, accounts.minimumAssets)
  })
  return [createAssetAccount, withdraw]
}
