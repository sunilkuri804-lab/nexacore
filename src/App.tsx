import { Analytics } from '@vercel/analytics/react';
import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import AllChainSwapTab from './components/AllChainSwapTab';
import LaunchBanner from './components/LaunchBanner';
import NexaCoreGamePage from './components/NexaCoreGamePage';
import ScamShieldTab from './components/ScamShieldTab';
import StepThreeVipTokenomics from './components/StepThreeVipTokenomics';
import TopNav from './components/TopNav';
import WalletModal from './components/WalletModal';
import {
  BURN_ADDRESS,
  NXC_DEXSCREENER_URL,
  NXC_JUPITER_SWAP_URL,
  NXC_LIVE_STATUS_TEXT,
  NXC_TOKEN_ADDRESS,
  SWAP_TARGETS,
  SwapTargetConfig,
  TEAM_EVM_WALLET,
  TEAM_SOL_WALLET,
} from './data/nexacoreData';
import {
  ConnectedWallet,
  TokenSecurityReport,
  WalletProviderType,
} from './types/nexacore';
import { logUserActivity } from './utils/activityLogger';
import {
  analyzeNxcTokenLiveOrFallback,
  analyzeTokenAddress,
  createFallbackNxcReport,
  searchDexScreenerTokens,
} from './utils/securityEngine';
import {
  checkNxcTokenBalance,
  connectRealSolanaWallet,
  getPhantomProvider,
} from './utils/web3Wallet';

function isGamePathname(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === '/game';
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [prefillSwapToken, setPrefillSwapToken] = useState<SwapTargetConfig | null>(null);

  // TOP SECTION: Universal Multi-Chain Search & AI Scanner State
  const [searchQuery, setSearchQuery] = useState('$NXC');
  const [searchResults, setSearchResults] = useState<TokenSecurityReport[]>([]);
  const [selectedSecurityReport, setSelectedSecurityReport] =
    useState<TokenSecurityReport | null>(() => createFallbackNxcReport());
  const [isSearchingToken, setIsSearchingToken] = useState(false);
  const [loadingPresetKey, setLoadingPresetKey] = useState<string | null>(null);
  const [isChartLoading, setIsChartLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Dedicated View State ('scanner' = View 1, 'trade' = View 2, 'bot' = View 3)
  const [activeView, setActiveView] = useState<'scanner' | 'trade' | 'bot'>('scanner');
  const [requestedTradeSide, setRequestedTradeSide] = useState<{
    side: 'buy' | 'sell';
    nonce: number;
    focusSwap?: boolean;
  } | null>(null);

  const isVipNxcHolder = (connected: ConnectedWallet | null): boolean => {
    if (!connected) return false;
    return connected.nxcBalance >= 50000;
  };

  const hasVipStatus = isVipNxcHolder(wallet);

  const handleRunSearch = async (queryOverride?: string, trackScanEvent = true) => {
    const query = (queryOverride ?? searchQuery).trim();
    if (!query) return;

    setSearchError(null);
    setRequestedTradeSide(null);
    setIsSearchingToken(true);
    try {
      const results = await searchDexScreenerTokens(query);
      setSearchResults(results);
      if (trackScanEvent) {
        logUserActivity('Token Scanned', {
          token: query,
          chain: results[0]?.chainId ?? selectedSecurityReport?.chainId ?? 'all',
          safetyScore: results[0]?.safetyScore ?? 'N/A',
        });
      }
      if (results.length > 0) {
        setSelectedSecurityReport(results[0]);
      } else {
        setSearchError(`No tokens found for "${query}".`);
      }
    } catch (err) {
      if (trackScanEvent) {
        logUserActivity('Token Scanned', {
          token: query,
          chain: selectedSecurityReport?.chainId ?? 'all',
          status: 'no_results',
        });
      }
      setSearchError(err instanceof Error ? err.message : 'Unable to search DexScreener.');
    } finally {
      setIsSearchingToken(false);
    }
  };

  const handleSelectQuickPreset = async (
    address: string,
    chain: 'solana' | 'ethereum' | 'bsc' | 'base' | 'auto',
    label: string,
    presetKey?: string
  ) => {
    logUserActivity('Quick Chain Clicked', {
      token: label,
      chain,
      address,
    });
    setSearchQuery(label);
    setSearchError(null);
    setRequestedTradeSide(null);
    setIsSearchingToken(true);
    setLoadingPresetKey(presetKey ?? label);
    try {
      const report =
        address === NXC_TOKEN_ADDRESS
          ? await analyzeNxcTokenLiveOrFallback()
          : await analyzeTokenAddress(address, chain);
      setSelectedSecurityReport(report);
      setSearchResults((prev) => {
        const filtered = prev.filter(
          (item) =>
            !(
              item.address.toLowerCase() === report.address.toLowerCase() &&
              item.chainId.toLowerCase() === report.chainId.toLowerCase()
            )
        );
        return [report, ...filtered].slice(0, 12);
      });
    } catch {
      await handleRunSearch(label, false);
    } finally {
      setIsSearchingToken(false);
      setLoadingPresetKey(null);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const buyToken = params.get('buy')?.trim();
    if (buyToken && buyToken.length >= 16) {
      setSearchQuery(buyToken);
      setIsSearchingToken(true);
      void analyzeTokenAddress(buyToken, 'auto')
        .then((report) => {
          setSearchResults([report]);
          setSelectedSecurityReport(report);
        })
        .catch(() => {
          void handleRunSearch(buyToken, false);
        })
        .finally(() => {
          setIsSearchingToken(false);
        });
    } else {
      void analyzeNxcTokenLiveOrFallback().then((nxcReport) => {
        setSelectedSecurityReport(nxcReport);
        setSearchResults([nxcReport]);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToPath = (nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleConnectWalletClick = async () => {
    if (wallet) {
      setIsWalletModalOpen(true);
      return;
    }

    const phantomProvider = getPhantomProvider();
    if (phantomProvider) {
      try {
        const connected = await connectRealSolanaWallet();
        setWallet(connected);
        return;
      } catch {
        // Open WalletModal if extension prompt dismissed or EVM needed
      }
    }

    setIsWalletModalOpen(true);
  };

  const handleRealWalletConnected = (connected: ConnectedWallet) => {
    setWallet(connected);
  };

  const handleConnectDemo = (provider: WalletProviderType, vipMode: boolean) => {
    const address =
      provider === 'phantom'
        ? '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU'
        : '0x8626f6940E2eb28930eFb4CeF49B2d1F2C9C1199';

    setWallet({
      provider,
      providerName: provider === 'phantom' ? 'Phantom' : 'MetaMask',
      address,
      chainLabel: provider === 'phantom' ? 'Solana' : 'EVM All-Chain',
      nxcBalance: vipMode ? 50000 : 0,
      isVipHolder: vipMode,
      isDemo: true,
    });
  };

  const handleToggleVip = () => {
    setWallet((prev) => {
      if (!prev) return null;
      const nextVip = !prev.isVipHolder;
      return {
        ...prev,
        isVipHolder: nextVip,
        nxcBalance: nextVip ? 50000 : 0,
      };
    });
  };

  const refreshOnChainNxcBalance = async (targetWallet: ConnectedWallet | null) => {
    if (!targetWallet || targetWallet.isDemo) return;
    try {
      const liveBalance = await checkNxcTokenBalance(
        targetWallet.address,
        targetWallet.provider
      );
      setWallet((prev) =>
        prev && prev.address === targetWallet.address
          ? {
              ...prev,
              nxcBalance: liveBalance,
              isVipHolder: liveBalance >= 50000,
            }
          : prev
      );
    } catch {
      // keep existing wallet balance if RPC temporarily unavailable
    }
  };

  const handleWalletConnectedFromAction = (
    address: string,
    providerType: 'phantom' | 'metamask' = 'phantom'
  ) => {
    const newWallet: ConnectedWallet = {
      provider: providerType,
      providerName: providerType === 'phantom' ? 'Phantom' : 'MetaMask / EVM',
      address,
      chainLabel: providerType === 'phantom' ? 'Solana Mainnet' : 'EVM Multi-Chain',
      nxcBalance: 0,
      isVipHolder: false,
      isDemo: false,
      connectionMode: 'extension',
    };
    setWallet(newWallet);
    void refreshOnChainNxcBalance(newWallet);
  };

  const handleSwapSuccessUpdate = (nxcReceived: number) => {
    if (nxcReceived > 0) {
      setWallet((prev) =>
        prev
          ? {
              ...prev,
              nxcBalance: prev.nxcBalance + nxcReceived,
              isVipHolder: prev.nxcBalance + nxcReceived >= 50000 || prev.isVipHolder,
            }
          : null
      );
    }
    if (wallet && !wallet.isDemo) {
      void refreshOnChainNxcBalance(wallet);
    }
  };

  const switchToView = (
    view: 'scanner' | 'trade' | 'bot',
    targetSide?: 'buy' | 'sell',
    focusSwap = false
  ) => {
    if (view === 'trade' && targetSide) {
      setRequestedTradeSide({ side: targetSide, nonce: Date.now(), focusSwap });
    }
    if (view === 'bot' && wallet && !wallet.isDemo) {
      void refreshOnChainNxcBalance(wallet);
    }
    setActiveView(view);
    if (!focusSwap) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleBuyNxcClick = () => {
    logUserActivity('Buy $NXC Clicked', {
      token: 'NXC',
      address: NXC_TOKEN_ADDRESS,
      chain: 'solana',
    });

    setPrefillSwapToken({ ...SWAP_TARGETS[0] });
    if (selectedSecurityReport?.address !== NXC_TOKEN_ADDRESS) {
      setSelectedSecurityReport(createFallbackNxcReport());
    }
    switchToView('trade', 'buy', true);

    void analyzeNxcTokenLiveOrFallback().then((rep) => {
      setSelectedSecurityReport(rep);
    });
  };

  if (isGamePathname(pathname)) {
    return (
      <>
        <NexaCoreGamePage onBackToHome={() => navigateToPath('/')} />
        <Analytics />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#06090F] text-slate-100 flex flex-col">
      <TopNav
        onSelectHome={() => switchToView('scanner')}
        wallet={wallet}
        onConnectWalletClick={() => void handleConnectWalletClick()}
      />

      <LaunchBanner
        onBuyNxcClick={handleBuyNxcClick}
        onPlayMiniAppClick={() => navigateToPath('/game')}
      />

      {/* Dedicated Single-View Container (Instant Switch, Zero Long Page Scrolling) */}
      <main className="mx-auto w-full max-w-[1080px] flex-1 px-4 py-5 sm:px-6">
        {activeView === 'scanner' && (
          <div className="animate-reveal">
            <ScamShieldTab
              queryInput={searchQuery}
              onQueryInputChange={setSearchQuery}
              onRunSearch={(q) => void handleRunSearch(q)}
              onSelectQuickPreset={(addr, chain, label, presetKey) =>
                void handleSelectQuickPreset(addr, chain, label, presetKey)
              }
              searchResults={searchResults}
              selectedReport={selectedSecurityReport}
              onSelectToken={(rep) => {
                setSelectedSecurityReport(rep);
                setRequestedTradeSide(null);
                setSearchError(null);
                logUserActivity('Token Scanned', {
                  token: rep.symbol || rep.address,
                  chain: rep.chainId,
                  safetyScore: rep.safetyScore,
                });
              }}
              isLoading={isSearchingToken}
              loadingPresetKey={loadingPresetKey}
              isChartLoading={isChartLoading}
              onBuyAction={() => {
                logUserActivity('Buy Clicked', {
                  token: selectedSecurityReport?.symbol || searchQuery,
                  chain: selectedSecurityReport?.chainId || 'all',
                  safetyScore: selectedSecurityReport?.safetyScore ?? 'N/A',
                });
                switchToView(
                  'trade',
                  'buy',
                  selectedSecurityReport?.address === NXC_TOKEN_ADDRESS
                );
              }}
              onSellAction={() => {
                logUserActivity('Sell Clicked', {
                  token: selectedSecurityReport?.symbol || searchQuery,
                  chain: selectedSecurityReport?.chainId || 'all',
                  safetyScore: selectedSecurityReport?.safetyScore ?? 'N/A',
                });
                switchToView('trade', 'sell');
              }}
              onJumpToTrade={() => {
                logUserActivity('Jump to Trade Clicked', {
                  token: selectedSecurityReport?.symbol || searchQuery,
                  chain: selectedSecurityReport?.chainId || 'all',
                  safetyScore: selectedSecurityReport?.safetyScore ?? 'N/A',
                });
                switchToView('trade');
              }}
              onJumpToAiBot={() => {
                logUserActivity('AI Bot Clicked', {
                  token: selectedSecurityReport?.symbol || searchQuery,
                  chain: selectedSecurityReport?.chainId || 'all',
                  safetyScore: selectedSecurityReport?.safetyScore ?? 'N/A',
                });
                switchToView('bot');
              }}
              errorMsg={searchError}
            />
          </div>
        )}

        {activeView === 'trade' && (
          <div className="animate-reveal">
            <AllChainSwapTab
              wallet={wallet}
              selectedReport={selectedSecurityReport}
              prefillToken={prefillSwapToken}
              requestedSide={requestedTradeSide}
              onSwapSuccess={(nxcReceived) => handleSwapSuccessUpdate(nxcReceived)}
              onFeeApproved={() => {}}
              onWalletConnected={handleWalletConnectedFromAction}
              onChartLoadingChange={setIsChartLoading}
              onBackToScanner={() => switchToView('scanner')}
            />
          </div>
        )}

        {activeView === 'bot' && (
          <div className="animate-reveal">
            <StepThreeVipTokenomics
              wallet={wallet}
              isVipHolder={hasVipStatus}
              selectedReport={selectedSecurityReport}
              onConnectWalletClick={() => void handleConnectWalletClick()}
              onBuyNxcClick={handleBuyNxcClick}
              onWalletConnected={handleWalletConnectedFromAction}
              onSwapSuccess={(nxcReceived) => handleSwapSuccessUpdate(nxcReceived)}
              onFeeApproved={() => {}}
              onBackToScanner={() => switchToView('scanner')}
            />
          </div>
        )}
      </main>

      {/* BOTTOM FOOTER — $NXC Tokenomics & Burn (Shown on Default Scanner View) */}
      {activeView === 'scanner' && (
        <footer className="border-t border-slate-800/80 bg-[#05080F] mt-4">
          <div className="mx-auto max-w-[1080px] px-4 py-6 sm:px-6">
            <div className="rounded-2xl border border-slate-800 bg-[#0B121F] p-5 space-y-4">
              <div className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-cyan-400">
                      <span>$NXC Tokenomics &amp; Burn</span>
                      <span className="rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-200 normal-case">
                        {NXC_LIVE_STATUS_TEXT}
                      </span>
                    </div>
                    <div className="font-display text-lg font-bold text-white">
                      Total Supply: 5,000,000,000 (500 Crore / 5B $NXC)
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleBuyNxcClick}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-1.5 text-xs sm:text-sm font-extrabold text-slate-950 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                    >
                      Buy $NXC
                    </button>
                    <a
                      href={NXC_DEXSCREENER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        logUserActivity('DexScreener Link Clicked', {
                          source: 'tokenomics_footer',
                          token: 'NXC',
                          address: NXC_TOKEN_ADDRESS,
                        })
                      }
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-slate-700/80 bg-[#06090F] px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>DexScreener</span>
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                    <a
                      href={NXC_JUPITER_SWAP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        logUserActivity('Swap on Jupiter Clicked', {
                          source: 'tokenomics_footer',
                          token: 'NXC',
                          address: NXC_TOKEN_ADDRESS,
                        })
                      }
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-slate-700/80 bg-[#06090F] px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Jupiter</span>
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 font-mono text-xs sm:text-sm">
                  <div className="rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-4 py-3 text-cyan-100 font-extrabold shadow-[0_0_20px_rgba(6,182,212,0.16)]">
                    🔒 80% Public Liquidity Pool (400 Crore / 4B $NXC) — 100% LP Locked on Meteora
                  </div>
                  <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-3 text-emerald-100 font-extrabold shadow-[0_0_20px_rgba(16,185,129,0.16)]">
                    🔒 20% Team / Growth Allocation (100 Crore / 1B $NXC) — Locked for 12 Months
                    (Zero Team Dump)
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/30 bg-[#06090F] px-4 py-3 text-xs sm:text-sm text-slate-200 leading-relaxed">
                🔥 <strong className="text-emerald-300">Deflationary Buyback &amp; Burn:</strong> Of
                the 0.5% Swap Fee, 20% goes to Team Wallet &amp; 80% buys back $NXC (1% of bought
                tokens to Team Wallet before 99% permanent Burn). 100% of the 0.3% AI Profit Share
                goes to Team Wallet.
              </div>

              <div className="grid grid-cols-1 gap-2 md:grid-cols-3 font-mono text-[11px] text-slate-300">
                <div className="rounded-lg border border-slate-800 bg-[#06090F] px-3 py-2 break-all">
                  <span className="text-slate-400">Solana Team Wallet: </span>
                  <span className="text-cyan-300">{TEAM_SOL_WALLET}</span>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#06090F] px-3 py-2 break-all">
                  <span className="text-slate-400">EVM Multi-Chain Team Wallet: </span>
                  <span className="text-emerald-300">{TEAM_EVM_WALLET}</span>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#06090F] px-3 py-2 break-all">
                  <span className="text-slate-400">Burn Address: </span>
                  <span className="text-amber-300">{BURN_ADDRESS}</span>
                </div>
              </div>
            </div>
          </div>
        </footer>
      )}

      <WalletModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        wallet={wallet}
        onConnectRealWallet={handleRealWalletConnected}
        onConnectDemo={handleConnectDemo}
        onToggleVip={handleToggleVip}
        onDisconnect={() => setWallet(null)}
        onSwapNxc={handleBuyNxcClick}
      />
      <Analytics />
    </div>
  );
}
