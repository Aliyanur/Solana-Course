import { PublicKey, Transaction } from '@solana/web3.js'
import type { WalletSession } from './vault'

type InjectedWallet = {
  publicKey?: { toBase58(): string }
  connect: (options?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toBase58(): string } }>
  disconnect: () => Promise<void>
  signTransaction: (transaction: Transaction) => Promise<Transaction>
}

declare global {
  interface Window {
    solana?: InjectedWallet
    phantom?: { solana?: InjectedWallet }
  }
}

function injectedWallet(): InjectedWallet {
  const wallet = window.phantom?.solana ?? window.solana
  if (!wallet) throw new Error('Install Phantom wallet to connect')
  return wallet
}

export async function connectWallet(): Promise<WalletSession> {
  const provider = injectedWallet()
  const response = await provider.connect()
  return {
    publicKey: new PublicKey(response.publicKey.toBase58()),
    signTransaction: (transaction) => provider.signTransaction(transaction)
  }
}

export async function disconnectWallet() {
  await injectedWallet().disconnect()
}
