import { useEffect, useState } from 'react';
import AllChainSwapTab from './components/AllChainSwapTab';
import AutonomousFeed from './components/AutonomousFeed';
import ScamShieldTab from './components/ScamShieldTab';
import StepThreeVipTokenomics from './components/StepThreeVipTokenomics';
import TopNav from './components/TopNav';
import WalletModal from './components/WalletModal';
import {
  NXC_TOKEN_ADDRESS,
  SOLANA_TRADE_TOKENS,
  SWAP_TARGETS,
  SwapTargetConfig,
} from './data/nexacoreData';
import {
  ConnectedWallet,
  Language,
  TokenSecurityReport,
  WalletProviderType,
} from './types/nexacore';
import { analyzeTokenAddress, searchDexScreenerTokens } from './utils/securityEngine';
import { connectRealSolanaWallet, getPhantomProvider } from './utils/web3Wallet';

export default function App() {
  const [language, setLanguage] = useState<Language>('en');
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [prefillSwapToken, setPrefillSwapToken] = useState<SwapTargetConfig | null>(null);

  // Step 1: Universal Token Search & AI Safety Score state
  const [searchQueryInput, setSearchQueryInput] = useState('BONK');
  const [searchResults, setSearchResults] = useState<TokenSecurityReport[]>([]);
  const [selectedSecurityReport, setSelectedSecurityReport] = useState<TokenSecurityReport | null>(
    null
  );
  const [isSearchingToken, setIsSearchingToken] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Shared active Solana token for Step 2 & Step 3 "Selected Coin Only"
  const [activeSolanaMint, setActiveSolanaMint] = useState<string>(SOLANA_TRADE_TOKENS[0].mint);
  const [activeSolanaSymbol, setActiveSolanaSymbol] = useState<string>(
    SOLANA_TRADE_TOKENS[0].symbol
  );

  // Step 3: Session burn counter
  const [totalBurnedUsdSession, setTotalBurnedUsdSession] = useState(14.8);

  const isVipNxcHolder = (connected: ConnectedWallet | null): boolean => {
    if (!connected) return false;
    if (NXC_TOKEN_ADDRESS !== 'COMING_SOON_DEC_7') {
      return connected.nxcBalance >= 50000;
    }
    return connected.isVipHolder && connected.nxcBalance >= 50000;
  };

  const hasVipStatus = isVipNxcHolder(wallet);

  const handleRunSearch = async (queryOverride?: string) => {
    const query = (queryOverride ?? searchQueryInput).trim();
    if (!query) {
      setSearchError('Enter a Token Name, Symbol (e.g., BONK, TRUMP, PEPE), or Contract Address.');
      return;
    }

    setSearchError(null);
    setIsSearchingToken(true);
    try {
      const results = await searchDexScreenerTokens(query);
      setSearchResults(results);
      if (results.length > 0) {
        setSelectedSecurityReport(results[0]);
      } else {
        setSearchError(`No live DexScreener pairs found for "${query}".`);
      }
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Unable to search DexScreener tokens right now.'
      );
    } finally {
      setIsSearchingToken(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const buyToken = params.get('buy')?.trim();
    if (buyToken && buyToken.length >= 16) {
      setSearchQueryInput(buyToken);
      setIsSearchingToken(true);
      void analyzeTokenAddress(buyToken, 'auto')
        .then((report) => {
          setSearchResults([report]);
          setSelectedSecurityReport(report);
        })
        .catch(() => {
          void handleRunSearch(buyToken);
        })
        .finally(() => {
          setIsSearchingToken(false);
        });
    } else {
      void handleRunSearch('BONK');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectToken = (report: TokenSecurityReport) => {
    setSelectedSecurityReport(report);
  };

  const handleConnectPhantomClick = async () => {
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
        // Fallback to WalletModal (which offers Phantom deep link + retry)
      }
    }

    setIsWalletModalOpen(true);
  };

  const handleConnectRealWallet = (connected: ConnectedWallet) => {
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

  const handleJumpToTradeSection = () => {
    setPrefillSwapToken({ ...SWAP_TARGETS[0] });
    const tradeEl = document.getElementById('step-2-trade');
    if (tradeEl) {
      tradeEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleInspectFromFeed = (address: string) => {
    setSearchQueryInput(address);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void handleRunSearch(address);
  };

  const handleSwapSuccessUpdate = (nxcReceived: number, burnedUsd: number) => {
    setTotalBurnedUsdSession((prev) => prev + burnedUsd);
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
  };

  const handleWalletConnectedFromAction = (address: string) => {
    setWallet({
      provider: 'phantom',
      providerName: 'Phantom',
      address,
      chainLabel: 'Solana Mainnet',
      nxcBalance: 0,
      isVipHolder: false,
      isDemo: false,
      connectionMode: 'extension',
    });
  };

  return (
    <div className="min-h-screen bg-[#06090F] text-slate-100 flex flex-col">
      {/* Top Header: NexaCore AI ($NXC) v2.1, EN / हिंदी Toggle, Connect Phantom */}
      <TopNav
        onSelectHome={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        language={language}
        onToggleLanguage={setLanguage}
        wallet={wallet}
        onConnectPhantomClick={() => void handleConnectPhantomClick()}
      />

      {/* Linear 3-Step Top-to-Bottom Terminal Flow */}
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 space-y-8">
        {/* STEP 1 (TOP): Universal Token Search & AI Safety Score */}
        <ScamShieldTab
          queryInput={searchQueryInput}
          onQueryInputChange={setSearchQueryInput}
          onRunSearch={(q) => void handleRunSearch(q)}
          searchResults={searchResults}
          selectedReport={selectedSecurityReport}
          onSelectToken={handleSelectToken}
          isLoading={isSearchingToken}
          errorMsg={searchError}
          language={language}
        />

        {/* STEP 2 (MIDDLE): Live Candlestick Chart & Manual Buy / Sell (0.5% Fee) */}
        <AllChainSwapTab
          wallet={wallet}
          selectedReport={selectedSecurityReport}
          prefillToken={prefillSwapToken}
          onFeeApproved={() => {}}
          onWalletConnected={handleWalletConnectedFromAction}
          onSwapSuccess={handleSwapSuccessUpdate}
          onActiveSolanaTokenChange={(mint, symbol) => {
            setActiveSolanaMint(mint);
            setActiveSolanaSymbol(symbol);
          }}
        />

        {/* STEP 3 (BOTTOM): VIP Access (50,000 $NXC), AI Auto-Trade Engine & 500 Crore (5B) Tokenomics */}
        <StepThreeVipTokenomics
          wallet={wallet}
          isVipHolder={hasVipStatus}
          totalBurnedUsdSession={totalBurnedUsdSession}
          selectedSolanaMint={activeSolanaMint}
          selectedSolanaSymbol={activeSolanaSymbol}
          onConnectPhantom={() => void handleConnectPhantomClick()}
          onOpenWalletModal={() => setIsWalletModalOpen(true)}
          onJumpToTradeNxc={handleJumpToTradeSection}
          onWalletConnected={handleWalletConnectedFromAction}
          onSwapSuccess={handleSwapSuccessUpdate}
        />

        {/* Compact Live Radar Feed */}
        <AutonomousFeed language={language} onInspectToken={handleInspectFromFeed} />
      </main>

      <footer className="mt-8 border-t border-slate-800/80 bg-[#070B12]">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between px-4 py-4 text-xs text-slate-500 sm:px-6">
          <span>
            NexaCore AI ($NXC) <span className="font-mono text-cyan-400">v2.1</span>
          </span>
          <span className="text-emerald-400 font-mono">100% Free Scans • 0.5% Trade Fee</span>
        </div>
      </footer>

      <WalletModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        wallet={wallet}
        onConnectRealWallet={handleConnectRealWallet}
        onConnectDemo={handleConnectDemo}
        onToggleVip={handleToggleVip}
        onDisconnect={() => setWallet(null)}
        onSwapNxc={handleJumpToTradeSection}
      />
    </div>
  );
}
