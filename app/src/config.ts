import { PublicKey, clusterApiUrl } from '@solana/web3.js'

export const PROGRAM_ID = new PublicKey('5Mt5EcuiqoizEPsFC6Rqz7ZwoVTAdMzbvHLiDB4DxoNH')
export const RPC_URL = import.meta.env.VITE_RPC_URL || clusterApiUrl('devnet')
export const EXPLORER_URL = 'https://explorer.solana.com'
export const SHARE_DECIMALS = 6
