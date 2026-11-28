import { Buffer } from 'buffer'
import { getAccount, getAssociatedTokenAddress, getMint, TOKEN_PROGRAM_ID } from '@solana/spl-token'
import { Connection, PublicKey, Transaction, type TransactionInstruction } from '@solana/web3.js'
import { PROGRAM_ID, RPC_URL } from '../config'
import { deriveVaultAddresses } from './instructions'

export type WalletSession = {
  publicKey: PublicKey
  signTransaction: (transaction: Transaction) => Promise<Transaction>
}

export type VaultSnapshot = {
  config: PublicKey
  admin: PublicKey
  assetMint: PublicKey
  shareMint: PublicKey
  vaultTokenAccount: PublicKey
  paused: boolean
  assetDecimals: number
  shareDecimals: number
  vaultAssets: bigint
  shareSupply: bigint
  hasExternalAssets: boolean
  externalAccountCount: number
  wallet: null | {
    sol: number
    assetTokens: bigint
    shares: bigint
    recordedShares: bigint
    hasUserCard: boolean
  }
}

function readPublicKey(data: Buffer, start: number): PublicKey {
  return new PublicKey(data.subarray(start, start + 32))
}

async function tokenBalance(connection: Connection, address: PublicKey): Promise<bigint> {
  const info = await connection.getAccountInfo(address, 'confirmed')
  if (!info) return 0n
  return (await getAccount(connection, address, 'confirmed')).amount
}

export async function loadVault(owner?: PublicKey): Promise<VaultSnapshot> {
  const connection = new Connection(RPC_URL, 'confirmed')
  const addresses = deriveVaultAddresses(owner)
  const configInfo = await connection.getAccountInfo(addresses.config, 'confirmed')
  if (!configInfo || !configInfo.owner.equals(PROGRAM_ID) || configInfo.data.length < 139) {
    throw new Error('Vault config is missing from devnet')
  }
  const data = Buffer.from(configInfo.data)
  const admin = readPublicKey(data, 8)
  const assetMint = readPublicKey(data, 40)
  const shareMint = readPublicKey(data, 72)
  const vaultTokenAccount = readPublicKey(data, 104)
  const paused = data[136] !== 0
  if (!shareMint.equals(addresses.shareMint)) throw new Error('Share mint does not match the vault PDA')

  const [assetMintInfo, shareMintInfo, vaultAssets, ownedTokenAccounts] = await Promise.all([
    getMint(connection, assetMint, 'confirmed'),
    getMint(connection, shareMint, 'confirmed'),
    tokenBalance(connection, vaultTokenAccount),
    connection.getTokenAccountsByOwner(addresses.config, { programId: TOKEN_PROGRAM_ID }, 'confirmed')
  ])
  const extraBalances = await Promise.all(ownedTokenAccounts.value
    .filter(({ pubkey }) => !pubkey.equals(vaultTokenAccount))
    .map(async ({ pubkey }) => tokenBalance(connection, pubkey)))
  const externalAccountCount = extraBalances.filter((amount) => amount > 0n).length

  let wallet = null
  if (owner && addresses.userPosition) {
    const assetAccount = await getAssociatedTokenAddress(assetMint, owner)
    const shareAccount = await getAssociatedTokenAddress(shareMint, owner)
    const [sol, assetTokens, shares, userPositionInfo] = await Promise.all([
      connection.getBalance(owner, 'confirmed'),
      tokenBalance(connection, assetAccount),
      tokenBalance(connection, shareAccount),
      connection.getAccountInfo(addresses.userPosition, 'confirmed')
    ])
    let recordedShares = 0n
    let hasUserCard = false
    if (userPositionInfo?.owner.equals(PROGRAM_ID) && userPositionInfo.data.length >= 81) {
      const userData = Buffer.from(userPositionInfo.data)
      const positionOwner = readPublicKey(userData, 8)
      const positionConfig = readPublicKey(userData, 40)
      if (positionOwner.equals(owner) && positionConfig.equals(addresses.config)) {
        recordedShares = userData.readBigUInt64LE(72)
        hasUserCard = true
      }
    }
    wallet = { sol: sol / 1e9, assetTokens, shares, recordedShares, hasUserCard }
  }

  return {
    config: addresses.config,
    admin,
    assetMint,
    shareMint,
    vaultTokenAccount,
    paused,
    assetDecimals: assetMintInfo.decimals,
    shareDecimals: shareMintInfo.decimals,
    vaultAssets,
    shareSupply: shareMintInfo.supply,
    hasExternalAssets: externalAccountCount > 0,
    externalAccountCount,
    wallet
  }
}

export async function sendWalletTransaction(session: WalletSession, instructions: TransactionInstruction[]) {
  const connection = new Connection(RPC_URL, 'confirmed')
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed')
  const transaction = new Transaction({ feePayer: session.publicKey, blockhash, lastValidBlockHeight }).add(...instructions)
  const signed = await session.signTransaction(transaction)
  const signature = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: false, preflightCommitment: 'confirmed' })
  const confirmation = await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, 'confirmed')
  if (confirmation.value.err) throw new Error('Transaction failed on devnet')
  return signature
}
