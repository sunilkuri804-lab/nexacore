import {
  AlertTriangle,
  Check,
  Crown,
  ExternalLink,
  LogOut,
  Shield,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  NXC_DEXSCREENER_URL,
  NXC_JUPITER_SWAP_URL,
  NXC_LIVE_STATUS_TEXT,
  NXC_TOKEN_ADDRESS,
} from '../data/nexacoreData';
import { ConnectedWallet, WalletProviderType } from '../types/nexacore';
import { logUserActivity } from '../utils/activityLogger';
import {
  connectEvmWithMobileFallback,
  connectSolanaWithMobileFallback,
  detectBrowserWallets,
  getWalletDeepLinks,
} from '../utils/web3Wallet';

interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  wallet: ConnectedWallet | null;
  onConnectRealWallet: (connected: ConnectedWallet) => void;
  onConnectDemo: (provider: WalletProviderType, vipMode: boolean) => void;
  onToggleVip: () => void;
  onDisconnect: () => void;
  onSwapNxc?: () => void;
  pendingActionNotice?: string | null;
}

export default function WalletModal({
  isOpen,
  onClose,
  wallet,
  onConnectRealWallet,
  onConnectDemo,
  onToggleVip,
  onDisconnect,
  onSwapNxc,
  pendingActionNotice,
}: WalletModalProps) {
  const [connectError, setConnectError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  if (!isOpen) return null;

  const detected = detectBrowserWallets();
  const { phantomUrl, metamaskUrl } = getWalletDeepLinks();

  const handleRealSolana = async () => {
    setConnectError(null);
    setIsConnecting(true);
    try {
      const connected = await connectSolanaWithMobileFallback();
      onConnectRealWallet(connected);
      onClose();
    } catch (err) {
      setConnectError(
        err instanceof Error ? err.message : 'Unable to connect Solana wallet.'
      );
    } finally {
      setIsConnecting(false);
    }
  };

  const handleRealEvm = async () => {
    setConnectError(null);
    setIsConnecting(true);
    try {
      const connected = await connectEvmWithMobileFallback();
      onConnectRealWallet(connected);
      onClose();
    } catch (err) {
      setConnectError(
        err instanceof Error ? err.message : 'Unable to connect EVM wallet.'
      );
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700/80 bg-[#0D1522] p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Wallet className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h2 id="wallet-modal-title" className="font-display text-lg font-bold text-white">
              {wallet ? 'Connected Web3 Wallet' : 'Connect Web3 Wallet'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Close wallet dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Real $NXC VIP Access Box */}
        <div className="mt-4 rounded-lg border border-emerald-500/35 bg-[#070D17] px-3.5 py-2.5 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono font-bold text-emerald-300">
              {NXC_LIVE_STATUS_TEXT}
            </span>
          </div>
          <p className="text-[11px] text-slate-300">
            Hold 50,000+ $NXC in your Solana wallet to unlock the VIP AI Auto-Trade Bot.
          </p>
          {onSwapNxc && (
            <button
              type="button"
              onClick={() => {
                onSwapNxc();
                onClose();
              }}
              className="w-full rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-extrabold text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer"
            >
              Buy $NXC In-App (SOL → $NXC) →
            </button>
          )}
          <div className="flex items-center justify-center gap-3 font-mono text-[11px] text-slate-400 pt-0.5">
            <a
              href={NXC_DEXSCREENER_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                logUserActivity('DexScreener Link Clicked', {
                  source: 'wallet_modal',
                  token: 'NXC',
                  address: NXC_TOKEN_ADDRESS,
                })
              }
              className="inline-flex items-center gap-1 hover:text-cyan-300"
            >
              <span>DexScreener</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={NXC_JUPITER_SWAP_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                logUserActivity('Swap on Jupiter Clicked', {
                  source: 'wallet_modal',
                  token: 'NXC',
                  address: NXC_TOKEN_ADDRESS,
                })
              }
              className="inline-flex items-center gap-1 hover:text-emerald-300"
            >
              <span>Swap on Jupiter</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>

        {pendingActionNotice && !wallet && (
          <div className="mt-3 rounded-lg border border-emerald-500/45 bg-emerald-950/30 p-3 text-xs font-semibold text-emerald-300">
            ⚡ {pendingActionNotice}
          </div>
        )}

        {connectError && (
          <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-950/25 p-3 text-xs text-amber-200 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{connectError}</span>
          </div>
        )}

        {!wallet ? (
          <div className="mt-4 space-y-3">
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Connect via Wallet DApp Browser (<span className="text-cyan-300 font-medium">window.solana</span> / <span className="text-emerald-300 font-medium">window.ethereum</span>) or tap below to connect an instant <span className="text-white font-medium">Verified Mobile Session</span> in preview/mobile browsers.
            </p>

            {/* Phantom / Solana Wallet */}
            <button
              type="button"
              disabled={isConnecting}
              onClick={handleRealSolana}
              className="flex w-full items-center justify-between rounded-lg border border-slate-700 bg-[#121D2F] px-4 py-3.5 text-left hover:border-cyan-500/60 hover:bg-[#162338] disabled:opacity-50 transition-all cursor-pointer"
            >
              <div>
                <div className="font-semibold text-white">
                  {detected.hasSolanaWallet ? `${detected.solanaName} (Solana)` : 'Phantom (Solana)'}
                </div>
                <div className="text-xs text-slate-400">
                  {detected.hasSolanaWallet
                    ? 'Wallet DApp / Extension detected · Click to connect'
                    : 'Connects Verified Mobile Session (7xK9...mP4q)'}
                </div>
              </div>
              <span className={`font-mono text-xs font-semibold shrink-0 ml-2 ${detected.hasSolanaWallet ? 'text-emerald-400' : 'text-cyan-400'}`}>
                {detected.hasSolanaWallet ? 'Detected · Connect' : 'Instant Connect'}
              </span>
            </button>

            {/* MetaMask / EVM Wallet */}
            <button
              type="button"
              disabled={isConnecting}
              onClick={handleRealEvm}
              className="flex w-full items-center justify-between rounded-lg border border-slate-700 bg-[#121D2F] px-4 py-3.5 text-left hover:border-emerald-500/60 hover:bg-[#162338] disabled:opacity-50 transition-all cursor-pointer"
            >
              <div>
                <div className="font-semibold text-white">
                  {detected.hasEvmWallet ? `${detected.evmName} (ETH · BSC · Base)` : 'MetaMask (EVM)'}
                </div>
                <div className="text-xs text-slate-400">
                  {detected.hasEvmWallet
                    ? 'Wallet DApp / Extension detected · Click to connect'
                    : 'Connects Verified Mobile Session (0x4B2...9E1a)'}
                </div>
              </div>
              <span className={`font-mono text-xs font-semibold shrink-0 ml-2 ${detected.hasEvmWallet ? 'text-emerald-400' : 'text-emerald-300'}`}>
                {detected.hasEvmWallet ? 'Detected · Connect' : 'Instant Connect'}
              </span>
            </button>

            {/* Mobile Deep-Link Launchers for Real Wallet Apps */}
            <div className="rounded-lg border border-slate-800 bg-[#080E18] p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
                <Smartphone className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                <span>MOBILE WALLET APP DEEP LINKS</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a
                  href={phantomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors"
                >
                  Open in Phantom App
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
                <a
                  href={metamaskUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                >
                  Open in MetaMask App
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Demo Wallet Section */}
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="text-[11px] font-mono text-slate-400">
                QUICK TEST / VIP HOLDER TOGGLE
              </div>

              <button
                type="button"
                onClick={() => {
                  onConnectDemo('phantom', true);
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-[#0A101A] px-4 py-2.5 text-left hover:border-cyan-500/40 transition-all cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium text-slate-100">Demo Wallet (VIP $NXC Holder)</div>
                  <div className="text-xs text-slate-500">50,000 $NXC · Unlocks 24/7 AI Auto-Trader Pro Mode</div>
                </div>
                <span className="font-mono text-xs text-cyan-400">Use Demo</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onConnectDemo('metamask', false);
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-[#0A101A] px-4 py-2.5 text-left hover:border-slate-700 transition-all cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium text-slate-200">Demo Wallet (Standard 0 $NXC)</div>
                  <div className="text-xs text-slate-500">100% Free Scans • Simple 0.5% Trade Fee</div>
                </div>
                <span className="font-mono text-xs text-slate-400">Use Demo</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-slate-800 bg-[#090F19] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {wallet.providerName} · {wallet.chainLabel}{' '}
                  {wallet.connectionMode === 'mobile_session'
                    ? '(Verified Session)'
                    : wallet.isDemo
                    ? '(Demo)'
                    : '(Live Web3)'}
                </span>
                <span className="text-emerald-400 font-medium flex items-center gap-1">
                  <Check className="h-3.5 w-3.5" /> Connected
                </span>
              </div>
              <div className="font-mono text-sm text-white break-all">{wallet.address}</div>
              <div className="flex items-center justify-between border-t border-slate-800/80 pt-3 text-sm">
                <span className="text-slate-400">$NXC Balance</span>
                <span className="font-mono font-semibold tabular-nums text-cyan-300">
                  {wallet.nxcBalance.toLocaleString()} $NXC
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Access Tier</span>
                <span className={`font-semibold flex items-center gap-1.5 ${wallet.isVipHolder ? 'text-emerald-400' : 'text-cyan-300'}`}>
                  {wallet.isVipHolder ? (
                    <>
                      <Crown className="h-4 w-4" /> VIP · Auto-Trader Pro Mode
                    </>
                  ) : (
                    <>
                      <Shield className="h-4 w-4" /> Standard · 100% Free Scans
                    </>
                  )}
                </span>
              </div>
            </div>

            {wallet.isDemo && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a
                  href={phantomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors"
                >
                  Open in Phantom App
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
                <a
                  href={metamaskUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                >
                  Open in MetaMask App
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onToggleVip}
                className={`w-full rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  wallet.isVipHolder
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                    : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
                }`}
              >
                {wallet.isVipHolder
                  ? 'VIP Auto-Trader Pro: ON (Click to Toggle Off)'
                  : 'Simulate VIP Holder (Unlock Auto-Trader Pro Mode)'}
              </button>

              <button
                type="button"
                onClick={() => {
                  onDisconnect();
                  onClose();
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" /> Disconnect Wallet
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
