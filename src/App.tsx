import { useEffect, useState } from 'react';
import AllChainSwapTab from './components/AllChainSwapTab';
import LaunchBanner from './components/LaunchBanner';
import ScamShieldTab from './components/ScamShieldTab';
import StepThreeVipTokenomics from './components/StepThreeVipTokenomics';
import TopNav from './components/TopNav';
import WalletModal from './components/WalletModal';
import {
  NXC_TOKEN_ADDRESS,
  SWAP_TARGETS,
  SwapTargetConfig,
} from './data/nexacoreData';
import {
  ConnectedWallet,
  TokenSecurityReport,
  WalletProviderType,
} from './types/nexacore';
import { analyzeTokenAddress, searchDexScreenerTokens } from './utils/securityEngine';
import { connectRealSolanaWallet, getPhantomProvider } from './utils/web3Wallet';

export default function App() {
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [prefillSwapToken, setPrefillSwapToken] = useState<SwapTargetConfig | null>(null);

  // TOP SECTION: Universal Multi-Chain Search & AI Scanner State
  const [searchQuery, setSearchQuery] = useState('BONK');
  const [searchResults, setSearchResults] = useState<TokenSecurityReport[]>([]);
  const [selectedSecurityReport, setSelectedSecurityReport] =
    useState<TokenSecurityReport | null>(null);
  const [isSearchingToken, setIsSearchingToken] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const isVipNxcHolder = (connected: ConnectedWallet | null): boolean => {
    if (!connected) return false;
    if (NXC_TOKEN_ADDRESS !== 'COMING_SOON_DEC_7') {
      return connected.nxcBalance >= 50000;
    }
    return connected.isVipHolder && connected.nxcBalance >= 50000;
  };

  const hasVipStatus = isVipNxcHolder(wallet);

  const handleRunSearch = async (queryOverride?: string) => {
    const query = (queryOverride ?? searchQuery).trim();
    if (!query) return;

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
      setSearchError(err instanceof Error ? err.message : 'Unable to search DexScreener.');
    } finally {
      setIsSearchingToken(false);
    }
  };

  const handleSelectQuickPreset = async (
    address: string,
    chain: 'solana' | 'ethereum' | 'bsc' | 'base' | 'auto',
    label: string
  ) => {
    setSearchQuery(label);
    setSearchError(null);
    setIsSearchingToken(true);
    try {
      const report = await analyzeTokenAddress(address, chain);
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
      void handleRunSearch(label);
    } finally {
      setIsSearchingToken(false);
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

  const handleWalletConnectedFromAction = (
    address: string,
    providerType: 'phantom' | 'metamask' = 'phantom'
  ) => {
    setWallet({
      provider: providerType,
      providerName: providerType === 'phantom' ? 'Phantom' : 'MetaMask / EVM',
      address,
      chainLabel: providerType === 'phantom' ? 'Solana Mainnet' : 'EVM Multi-Chain',
      nxcBalance: 0,
      isVipHolder: false,
      isDemo: false,
      connectionMode: 'extension',
    });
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

  const handleBuyNxcClick = () => {
    if (NXC_TOKEN_ADDRESS !== 'COMING_SOON_DEC_7') {
      void analyzeTokenAddress(NXC_TOKEN_ADDRESS, 'solana')
        .then((rep) => {
          setSelectedSecurityReport(rep);
          document.getElementById('step-2-trade')?.scrollIntoView({ behavior: 'smooth' });
        })
        .catch(() => {
          setIsWalletModalOpen(true);
        });
      return;
    }
    setPrefillSwapToken({ ...SWAP_TARGETS[0] });
    setIsWalletModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#06090F] text-slate-100 flex flex-col">
      <TopNav
        onSelectHome={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        wallet={wallet}
        onConnectWalletClick={() => void handleConnectWalletClick()}
      />

      <LaunchBanner onBuyNxcClick={handleBuyNxcClick} />

      {/* Clean, Spacious 2-Screen Scrollable Multi-Chain Flow */}
      <main className="mx-auto w-full max-w-[1080px] flex-1 px-4 py-6 sm:px-6 space-y-6">
        {/* TOP SECTION — Universal Multi-Chain Token Search & AI Scanner */}
        <ScamShieldTab
          queryInput={searchQuery}
          onQueryInputChange={setSearchQuery}
          onRunSearch={(q) => void handleRunSearch(q)}
          onSelectQuickPreset={(addr, chain, label) =>
            void handleSelectQuickPreset(addr, chain, label)
          }
          searchResults={searchResults}
          selectedReport={selectedSecurityReport}
          onSelectToken={(rep) => {
            setSelectedSecurityReport(rep);
            setSearchError(null);
          }}
          isLoading={isSearchingToken}
          errorMsg={searchError}
        />

        {/* MIDDLE SECTION — Multi-Chain Live Chart & Multi-Chain Manual Buy / Sell */}
        <AllChainSwapTab
          wallet={wallet}
          selectedReport={selectedSecurityReport}
          prefillToken={prefillSwapToken}
          onSwapSuccess={(nxcReceived) => handleSwapSuccessUpdate(nxcReceived)}
          onFeeApproved={() => {}}
          onWalletConnected={handleWalletConnectedFromAction}
        />

        {/* LOWER SECTION — Multi-Chain AI Auto-Bot (50,000 $NXC VIP Gate) */}
        <StepThreeVipTokenomics
          wallet={wallet}
          isVipHolder={hasVipStatus}
          selectedReport={selectedSecurityReport}
          onConnectWalletClick={() => void handleConnectWalletClick()}
          onBuyNxcClick={handleBuyNxcClick}
          onWalletConnected={handleWalletConnectedFromAction}
          onSwapSuccess={(nxcReceived) => handleSwapSuccessUpdate(nxcReceived)}
          onFeeApproved={() => {}}
        />
      </main>

      {/* BOTTOM FOOTER — $NXC Tokenomics */}
      <footer className="border-t border-slate-800/80 bg-[#05080F] mt-4">
        <div className="mx-auto max-w-[1080px] px-4 py-6 sm:px-6">
          <div className="rounded-2xl border border-slate-800 bg-[#0B121F] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="font-mono text-xs font-bold uppercase tracking-wider text-cyan-400">
                $NXC Tokenomics
              </div>
              <div className="font-display text-lg font-bold text-white">
                Total Supply: 5,000,000,000 (500 Crore / 5B $NXC)
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
              <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-4 py-2.5 text-cyan-200 font-bold">
                80% Public Liquidity Pool (400 Crore / 4B $NXC)
              </div>
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-emerald-200 font-bold">
                20% Creator / Growth (100 Crore / 1B $NXC)
              </div>
            </div>
          </div>
          <div className="mt-3 text-center font-mono text-[11px] text-slate-500">
            NexaCore AI ($NXC) · 0.5% Protocol Fee per Approved On-Chain Swap · English Terminal
          </div>
        </div>
      </footer>

      <WalletModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        wallet={wallet}
        onConnectRealWallet={setWallet}
        onConnectDemo={handleConnectDemo}
        onToggleVip={handleToggleVip}
        onDisconnect={() => setWallet(null)}
        onSwapNxc={() => setPrefillSwapToken({ ...SWAP_TARGETS[0] })}
      />
    </div>
  );
}
