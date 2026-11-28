import { useCallback, useEffect, useMemo, useState } from 'react'
import { EXPLORER_URL } from './config'
import { formatAmount, parseAmount } from './lib/amount'
import { deriveVaultAddresses, makeDepositInstructions, makeInitializeUserInstruction, makeWithdrawInstructions } from './lib/instructions'
import { previewAssets, previewShares, withSlippageFloor } from './lib/math'
import { connectWallet, disconnectWallet } from './lib/wallet'
import { loadVault, sendWalletTransaction, type VaultSnapshot, type WalletSession } from './lib/vault'
import './styles.css'

type Notice = { text: string; signature?: string; error?: boolean }

const shortAddress = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`

export default function App() {
  const [wallet, setWallet] = useState<WalletSession | null>(null)
  const [vault, setVault] = useState<VaultSnapshot | null>(null)
  const [depositInput, setDepositInput] = useState('')
  const [withdrawInput, setWithdrawInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<Notice | null>(null)

  const refresh = useCallback(async () => {
    try {
      const state = await loadVault(wallet?.publicKey)
      setVault(state)
      setNotice((current) => current?.error ? current : null)
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Could not load vault from devnet', error: true })
    } finally {
      setLoading(false)
    }
  }, [wallet])

  useEffect(() => {
    void refresh()
    const interval = window.setInterval(() => void refresh(), 20_000)
    return () => window.clearInterval(interval)
  }, [refresh])

  const depositPreview = useMemo(() => {
    if (!vault || !depositInput) return null
    try {
      const amount = parseAmount(depositInput, vault.assetDecimals)
      return { amount, shares: previewShares(amount, vault.vaultAssets, vault.shareSupply, vault.assetDecimals, vault.shareDecimals) }
    } catch {
      return null
    }
  }, [depositInput, vault])

  const withdrawPreview = useMemo(() => {
    if (!vault || !withdrawInput) return null
    try {
      const shares = parseAmount(withdrawInput, vault.shareDecimals)
      return { shares, assets: previewAssets(shares, vault.vaultAssets, vault.shareSupply) }
    } catch {
      return null
    }
  }, [withdrawInput, vault])

  const locked = Boolean(vault?.paused || vault?.hasExternalAssets)

  async function runAction(action: () => Promise<string>, success: string) {
    setBusy(true)
    setNotice(null)
    try {
      const signature = await action()
      setNotice({ text: success, signature })
      setDepositInput('')
      setWithdrawInput('')
      await refresh()
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Transaction failed', error: true })
    } finally {
      setBusy(false)
    }
  }

  async function handleConnect() {
    try {
      const session = await connectWallet()
      setWallet(session)
      setNotice({ text: 'Wallet connected. Check Phantom is set to Devnet.' })
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Could not connect wallet', error: true })
    }
  }

  async function handleDisconnect() {
    try {
      await disconnectWallet()
    } finally {
      setWallet(null)
    }
  }

  function createUserCard() {
    if (!wallet || !vault) return
    const addresses = deriveVaultAddresses(wallet.publicKey)
    if (!addresses.userPosition) return
    void runAction(
      () => sendWalletTransaction(wallet, [makeInitializeUserInstruction(wallet.publicKey, vault.config, vault.shareMint, addresses.userPosition!)]),
      'Your share account is ready'
    )
  }

  function deposit() {
    if (!wallet || !vault || !depositPreview || !vault.wallet?.hasUserCard) return
    if (locked) return
    const addresses = deriveVaultAddresses(wallet.publicKey)
    if (!addresses.userPosition) return
    const minimumShares = withSlippageFloor(depositPreview.shares)
    void runAction(
      () => sendWalletTransaction(wallet, makeDepositInstructions(wallet.publicKey, {
        config: vault.config,
        assetMint: vault.assetMint,
        vaultTokenAccount: vault.vaultTokenAccount,
        shareMint: vault.shareMint,
        userPosition: addresses.userPosition!,
        amount: depositPreview.amount,
        minimumShares
      })),
      'Deposit complete. Shares were added to your wallet.'
    )
  }

  function withdraw() {
    if (!wallet || !vault || !withdrawPreview || !vault.wallet?.hasUserCard) return
    if (locked) return
    const addresses = deriveVaultAddresses(wallet.publicKey)
    if (!addresses.userPosition) return
    const availableShares = vault.wallet.shares < vault.wallet.recordedShares ? vault.wallet.shares : vault.wallet.recordedShares
    if (withdrawPreview.shares > availableShares) {
      setNotice({ text: `You can withdraw up to ${formatAmount(availableShares, vault.shareDecimals)} shares.`, error: true })
      return
    }
    const minimumAssets = withSlippageFloor(withdrawPreview.assets)
    void runAction(
      () => sendWalletTransaction(wallet, makeWithdrawInstructions(wallet.publicKey, {
        config: vault.config,
        assetMint: vault.assetMint,
        vaultTokenAccount: vault.vaultTokenAccount,
        shareMint: vault.shareMint,
        userPosition: addresses.userPosition!,
        shares: withdrawPreview.shares,
        minimumAssets
      })),
      'Withdrawal complete. Tokens were sent to your wallet.'
    )
  }

  const sharePrice = vault && vault.shareSupply > 0n
  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Vault home">
          <span className="brand-mark">V</span>
          <span>liquid<span className="brand-light">ity</span></span>
        </a>
        <div className="top-actions">
          <span className="network-pill"><i /> Solana Devnet</span>
          {wallet ? (
            <button className="wallet-button connected" onClick={() => void handleDisconnect()}>{shortAddress(wallet.publicKey.toBase58())} <span>×</span></button>
          ) : (
            <button className="wallet-button" onClick={() => void handleConnect()}>Connect wallet <span>↗</span></button>
          )}
        </div>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">SOLANA · LIQUIDITY VAULT</p>
          <h1>Your tokens,<br /><span>working together.</span></h1>
          <p className="hero-text">Deposit into the vault and receive shares that represent your part of it.</p>
          <div className="hero-note"><span className="note-icon">↗</span><span>Built for learning on Devnet. Tokens have no real value.</span></div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="art-core"><span>V</span><small>VAULT</small></div>
          <div className="coin coin-top">◎</div><div className="coin coin-side">S</div>
          <div className="art-caption">ONE VAULT<br /><b>SHARED VALUE</b></div>
        </div>
      </section>

      <section className="stats-grid" aria-label="Vault information">
        <article className="stat-card stat-primary">
          <span className="stat-label">Main account assets</span>
          <strong>{loading ? '...' : vault ? formatAmount(vault.vaultAssets, vault.assetDecimals) : '—'} <small>TOKEN_A</small></strong>
          <span className="stat-foot">TOKEN_A held in the main account</span>
        </article>
        <article className="stat-card">
          <span className="stat-label">Shares in circulation</span>
          <strong>{loading ? '...' : vault ? formatAmount(vault.shareSupply, vault.shareDecimals) : '—'} <small>SHARES</small></strong>
          <span className="stat-foot">Each share is part of the vault</span>
        </article>
        <article className="stat-card">
          <span className="stat-label">Current share value</span>
          <strong>{loading ? '...' : vault ? vault.hasExternalAssets ? 'Unavailable' : sharePrice ? `${formatAmount(previewAssets(10n ** BigInt(vault.shareDecimals), vault.vaultAssets, vault.shareSupply), vault.assetDecimals)} TOKEN_A` : '1 TOKEN_A' : '—'}</strong>
          <span className="stat-foot">{vault?.hasExternalAssets ? 'External assets are not in this estimate' : 'Estimate from the main vault account'}</span>
        </article>
      </section>

      <section className="workspace">
        <div className="position-card panel">
          <div className="panel-heading">
            <div><p className="eyebrow">YOUR ACCOUNT</p><h2>My position</h2></div>
            {wallet && <span className="address-chip">{shortAddress(wallet.publicKey.toBase58())}</span>}
          </div>
          {wallet && vault?.wallet ? (
            <>
              <div className="position-highlight">
                <div><span className="stat-label">Your shares</span><strong>{formatAmount(vault.wallet.shares, vault.shareDecimals)} <small>SHARES</small></strong></div>
                <div className="share-symbol">S</div>
              </div>
              <div className="balance-line"><span>Wallet token balance</span><strong>{formatAmount(vault.wallet.assetTokens, vault.assetDecimals)} TOKEN_A</strong></div>
              <div className="balance-line"><span>Recorded vault shares</span><strong>{formatAmount(vault.wallet.recordedShares, vault.shareDecimals)}</strong></div>
              <div className="balance-line"><span>Wallet SOL</span><strong>{vault.wallet.sol.toFixed(3)} SOL</strong></div>
              {!vault.wallet.hasUserCard && <button className="secondary-button full-button" disabled={busy || vault.wallet.sol < 0.005} onClick={createUserCard}>Create my share account</button>}
              {vault.wallet.sol < 0.005 && <p className="small-hint">Add some devnet SOL to your wallet for transaction fees.</p>}
            </>
          ) : (
            <div className="empty-position"><div className="empty-icon">◎</div><h3>Connect to see your position</h3><p>Your token and share balances will appear here.</p><button className="secondary-button" onClick={() => void handleConnect()}>Connect wallet</button></div>
          )}
        </div>

        <div className="actions-column">
          <div className="panel action-panel">
            <div className="panel-heading action-heading"><div><p className="eyebrow">ADD TO THE VAULT</p><h2>Deposit tokens</h2></div><span className="action-icon">↓</span></div>
            <div className="input-wrap"><label htmlFor="deposit-amount">Amount</label><div className="amount-input"><input id="deposit-amount" inputMode="decimal" placeholder="0.00" value={depositInput} onChange={(event) => setDepositInput(event.target.value)} /><span>TOKEN_A</span></div></div>
            <div className="preview-line"><span>Estimated shares</span><strong>{vault && depositPreview ? `${formatAmount(depositPreview.shares, vault.shareDecimals)} SHARES` : '—'}</strong></div>
            <button className="primary-button full-button" disabled={!wallet || !vault?.wallet?.hasUserCard || !depositPreview || depositPreview.amount <= 0n || depositPreview.shares <= 0n || locked || busy} onClick={deposit}>{busy ? 'Waiting for wallet...' : 'Deposit tokens'}</button>
            {!wallet && <p className="small-hint">Connect your wallet to make a deposit.</p>}
            {wallet && vault?.wallet && !vault.wallet.hasUserCard && <p className="small-hint">Create your share account first.</p>}
          </div>
          <div className="panel action-panel">
            <div className="panel-heading action-heading"><div><p className="eyebrow">TAKE YOUR PART</p><h2>Withdraw shares</h2></div><span className="action-icon action-icon-alt">↑</span></div>
            <div className="input-wrap"><label htmlFor="withdraw-amount">Shares to burn</label><div className="amount-input"><input id="withdraw-amount" inputMode="decimal" placeholder="0.00" value={withdrawInput} onChange={(event) => setWithdrawInput(event.target.value)} /><span>SHARES</span></div></div>
            <div className="preview-line"><span>Estimated tokens</span><strong>{vault && withdrawPreview ? `${formatAmount(withdrawPreview.assets, vault.assetDecimals)} TOKEN_A` : '—'}</strong></div>
            <button className="secondary-button full-button" disabled={!wallet || !vault?.wallet?.hasUserCard || !withdrawPreview || withdrawPreview.shares <= 0n || withdrawPreview.assets <= 0n || locked || busy} onClick={withdraw}>{busy ? 'Waiting for wallet...' : 'Withdraw tokens'}</button>
            {wallet && vault?.wallet && <p className="small-hint">Available: {formatAmount(vault.wallet.shares < vault.wallet.recordedShares ? vault.wallet.shares : vault.wallet.recordedShares, vault.shareDecimals)} shares.</p>}
          </div>
        </div>
      </section>

      {vault && (vault.paused || vault.hasExternalAssets) && (
        <section className="guard-banner">
          <span className="guard-symbol">!</span>
          <div><strong>{vault.paused ? 'Vault is paused' : 'Vault has assets outside its main account'}</strong><p>{vault.paused ? 'Deposit and withdrawal are disabled by the vault admin.' : `${vault.externalAccountCount} other token account(s) have a balance. Deposit and withdrawal stay disabled so the share estimate does not ignore them.`}</p></div>
        </section>
      )}

      {notice && <div className={`notice ${notice.error ? 'notice-error' : ''}`} role="status"><span>{notice.error ? '!' : '✓'}</span><div>{notice.text}{notice.signature && <a href={`${EXPLORER_URL}/tx/${notice.signature}?cluster=devnet`} target="_blank" rel="noreferrer">View transaction ↗</a>}</div><button onClick={() => setNotice(null)} aria-label="Dismiss">×</button></div>}

      <footer className="footer"><span>Solana Superteams · Week 14</span><span>Devnet learning project</span></footer>
    </main>
  )
}
