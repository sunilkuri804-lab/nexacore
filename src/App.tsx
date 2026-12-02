import { useEffect, useState } from 'react';
import AllChainSwapTab from './components/AllChainSwapTab';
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

  // Card 1: Search & AI Safety Score
  const [searchQueryInput, setSearchQueryInput] = useState('BONK');
  const [searchResults, setSearchResults] = useState<TokenSecurityReport[]>([]);
  const [selectedSecurityReport, setSelectedSecurityReport] = useState<TokenSecurityReport | null>(
    null
  );
  const [isSearchingToken, setIsSearchingToken] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Shared active Solana mint for Card 2 & Card 3
  const [activeSolanaMint, setActiveSolanaMint] = useState<string>(SOLANA_TRADE_TOKENS[0].mint);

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
      setSearchError('Enter a token name or contract address (e.g. BONK, SOL).');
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
        setSearchError(`No tokens found for "${query}".`);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to search tokens right now.');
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
        // Fallback to WalletModal
      }
    }

    setIsWalletModalOpen(true);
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
      {/* Header: NexaCore AI ($NXC), EN/हिंदी toggle, Connect Phantom */}
      <TopNav
        onSelectHome={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        language={language}
        onToggleLanguage={setLanguage}
        wallet={wallet}
        onConnectPhantomClick={() => void handleConnectPhantomClick()}
      />

      {/* Minimal 3-Card Vertical Layout */}
      <main className="mx-auto w-full max-w-[780px] flex-1 px-4 py-6 sm:px-6 space-y-5">
        {/* CARD 1: Search & AI Safety Score */}
        <ScamShieldTab
          queryInput={searchQueryInput}
          onQueryInputChange={setSearchQueryInput}
          onRunSearch={(q) => void handleRunSearch(q)}
          searchResults={searchResults}
          selectedReport={selectedSecurityReport}
          onSelectToken={setSelectedSecurityReport}
          isLoading={isSearchingToken}
          errorMsg={searchError}
          language={language}
        />

        {/* CARD 2: Live Chart & Simple Buy / Sell */}
        <AllChainSwapTab
          wallet={wallet}
          selectedReport={selectedSecurityReport}
          prefillToken={prefillSwapToken}
          onFeeApproved={() => {}}
          onWalletConnected={handleWalletConnectedFromAction}
          onSwapSuccess={(nxcReceived) => handleSwapSuccessUpdate(nxcReceived)}
          onActiveSolanaTokenChange={(mint) => setActiveSolanaMint(mint)}
        />

        {/* CARD 3: Simple VIP & AI Auto-Bot */}
        <StepThreeVipTokenomics
          wallet={wallet}
          isVipHolder={hasVipStatus}
          selectedSolanaMint={activeSolanaMint}
          onWalletConnected={handleWalletConnectedFromAction}
          onSwapSuccess={(nxcReceived) => handleSwapSuccessUpdate(nxcReceived)}
        />
      </main>

      <WalletModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        wallet={wallet}
        onConnectRealWallet={setWallet}
        onConnectDemo={handleConnectDemo}
        onToggleVip={handleToggleVip}
        onDisconnect={() => setWallet(null)}
        onSwapNxc={handleJumpToTradeSection}
      />
    </div>
  );
}
