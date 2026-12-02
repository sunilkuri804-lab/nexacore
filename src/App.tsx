import { Crown, Flame, Repeat, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import AllChainSwapTab from './components/AllChainSwapTab';
import AutonomousFeed from './components/AutonomousFeed';
import BuybackBurnTab from './components/BuybackBurnTab';
import ScamShieldTab from './components/ScamShieldTab';
import TopNav from './components/TopNav';
import VipAccessTab from './components/VipAccessTab';
import WalletModal from './components/WalletModal';
import { NXC_TOKEN_ADDRESS, SWAP_TARGETS, SwapTargetConfig } from './data/nexacoreData';
import {
  AutoTradeConfig,
  ChainId,
  ConnectedWallet,
  Language,
  QuickBuyReceipt,
  TokenSecurityReport,
  ToolTab,
  WalletProviderType,
} from './types/nexacore';
import { analyzeTokenAddress } from './utils/securityEngine';
import {
  connectRealSolanaWallet,
  executeJupiterQuickBuy,
  getPhantomProvider,
} from './utils/web3Wallet';

export default function App() {
  const [activeTab, setActiveTab] = useState<ToolTab>('scanner');
  const [language, setLanguage] = useState<Language>('en');
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [prefillSwapToken, setPrefillSwapToken] = useState<SwapTargetConfig | null>(null);

  // Tab 1: AI Token Scanner state + ?buy= Quick-Buy state
  const [tokenAddressInput, setTokenAddressInput] = useState('');
  const [securityReport, setSecurityReport] = useState<TokenSecurityReport | null>(null);
  const [isScanningToken, setIsScanningToken] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [directBuyAddress, setDirectBuyAddress] = useState<string | null>(null);
  const [quickBuyLoadingAmount, setQuickBuyLoadingAmount] = useState<number | null>(null);
  const [quickBuyReceipt, setQuickBuyReceipt] = useState<QuickBuyReceipt | null>(null);
  const [quickBuyError, setQuickBuyError] = useState<string | null>(null);
  const [pendingQuickBuy, setPendingQuickBuy] = useState<{
    report: TokenSecurityReport;
    solAmount: number;
  } | null>(null);

  // Tab 3 & 4: $NXC Tokenomics & Burn session + 24/7 AI Auto-Bot configuration
  const [totalBurnedUsdSession, setTotalBurnedUsdSession] = useState(14.8);
  const [autoTradeConfig, setAutoTradeConfig] = useState<AutoTradeConfig>({
    enabled: false,
    budgetAmount: 0.5,
    budgetUnit: 'SOL',
    takeProfitPct: 20,
    trailingStopBreakEven: true,
  });

  const isVipNxcHolder = (connected: ConnectedWallet | null): boolean => {
    if (!connected) return false;
    if (NXC_TOKEN_ADDRESS !== 'COMING_SOON_DEC_7') {
      return connected.nxcBalance >= 50000;
    }
    return connected.isVipHolder && connected.nxcBalance >= 50000;
  };

  const hasVipStatus = isVipNxcHolder(wallet);

  const executeTokenScan = async (addressOverride?: string, chainOverride: ChainId = 'auto') => {
    const targetAddr = (addressOverride ?? tokenAddressInput).trim();
    setScanError(null);
    setIsScanningToken(true);
    try {
      const result = await analyzeTokenAddress(targetAddr, chainOverride);
      setSecurityReport(result);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to scan token contract.');
    } finally {
      setIsScanningToken(false);
    }
  };

  const handleRequestTokenScan = (addressOverride?: string, chainOverride: ChainId = 'auto') => {
    const targetAddr = (addressOverride ?? tokenAddressInput).trim();
    if (!targetAddr) {
      setScanError('Paste a token contract address or click a quick-test coin pill.');
      return;
    }
    void executeTokenScan(targetAddr, chainOverride);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const buyToken = params.get('buy')?.trim();
    if (buyToken && buyToken.length >= 16) {
      setActiveTab('scanner');
      setTokenAddressInput(buyToken);
      setDirectBuyAddress(buyToken);
      void executeTokenScan(buyToken, 'auto');
    }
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
        // Fallback to WalletModal (which offers Phantom deep link + retry)
      }
    }

    setIsWalletModalOpen(true);
  };

  const runQuickBuySwap = async (report: TokenSecurityReport, solAmount: number) => {
    setQuickBuyError(null);
    setQuickBuyReceipt(null);
    setQuickBuyLoadingAmount(solAmount);
    try {
      const receipt = await executeJupiterQuickBuy({
        tokenAddress: report.address,
        tokenSymbol: report.symbol,
        tokenPriceUsd: report.priceUsd > 0 ? report.priceUsd : 0.01,
        chainId: report.chainId,
        solAmount,
      });
      const provider = getPhantomProvider();
      const connectedAddress = provider?.publicKey?.toString();
      if (!wallet && connectedAddress) {
        setWallet({
          provider: 'phantom',
          providerName: provider?.isPhantom ? 'Phantom' : 'Solana Wallet',
          address: connectedAddress,
          chainLabel: 'Solana Mainnet',
          nxcBalance: 0,
          isVipHolder: false,
          isDemo: false,
          connectionMode: 'extension',
        });
      }
      setQuickBuyReceipt(receipt);
      setTotalBurnedUsdSession((prev) => prev + receipt.burnUsd);
    } catch (err) {
      setQuickBuyError(
        err instanceof Error ? err.message : 'Quick-Buy transaction cancelled in wallet.'
      );
    } finally {
      setQuickBuyLoadingAmount(null);
    }
  };

  const handleQuickBuyAmount = async (report: TokenSecurityReport, solAmount: number) => {
    await runQuickBuySwap(report, solAmount);
  };

  const handleConnectRealWallet = (connected: ConnectedWallet) => {
    setWallet(connected);
    if (pendingQuickBuy) {
      const { report, solAmount } = pendingQuickBuy;
      setPendingQuickBuy(null);
      void runQuickBuySwap(report, solAmount);
    }
  };

  const handleConnectDemo = (provider: WalletProviderType, vipMode: boolean) => {
    const address =
      provider === 'phantom'
        ? '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU'
        : '0x8626f6940E2eb28930eFb4CeF49B2d1F2C9C1199';

    const demoWallet: ConnectedWallet = {
      provider,
      providerName: provider === 'phantom' ? 'Phantom' : 'MetaMask',
      address,
      chainLabel: provider === 'phantom' ? 'Solana' : 'EVM All-Chain',
      nxcBalance: vipMode ? 50000 : 0,
      isVipHolder: vipMode,
      isDemo: true,
    };

    setWallet(demoWallet);
    if (pendingQuickBuy) {
      setPendingQuickBuy(null);
    }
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

  const mapChainToLifiId = (chainName: string): number => {
    const lower = chainName.toLowerCase();
    if (lower.includes('solana')) return 1151111081099710;
    if (lower.includes('bsc') || lower.includes('bnb')) return 56;
    if (lower.includes('base')) return 8453;
    if (lower.includes('poly')) return 137;
    if (lower.includes('arb')) return 42161;
    return 1;
  };

  const handleQuickSwapFromReport = (report: TokenSecurityReport) => {
    const isSol = report.chainId.toLowerCase().includes('solana');
    setPrefillSwapToken({
      symbol: report.symbol,
      name: report.name,
      priceUsd: report.priceUsd > 0 ? report.priceUsd : 0.01,
      chain: report.chainId,
      chainType: isSol ? 'solana' : 'evm',
      lifiChainId: mapChainToLifiId(report.chainId),
      contractAddress: report.address,
    });
    setActiveTab('swap');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSwapNxc = () => {
    setPrefillSwapToken(SWAP_TARGETS[0]);
    setActiveTab('swap');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleInspectFromFeed = (address: string, chain: string) => {
    setActiveTab('scanner');
    setTokenAddressInput(address);
    const mappedChain: ChainId =
      chain === 'solana' || chain === 'ethereum' || chain === 'bsc' || chain === 'base'
        ? chain
        : 'auto';
    window.scrollTo({ top: 0, behavior: 'smooth' });
    handleRequestTokenScan(address, mappedChain);
  };

  const TOOL_TABS: { id: ToolTab; label: string; icon: typeof ShieldCheck }[] = [
    { id: 'scanner', label: '1. AI Scanner', icon: ShieldCheck },
    { id: 'swap', label: '2. Trade', icon: Repeat },
    { id: 'tokenomics', label: '3. $NXC Tokenomics', icon: Flame },
    { id: 'vip', label: '4. VIP Access', icon: Crown },
  ];

  return (
    <div className="min-h-screen bg-[#06090F] text-slate-100 flex flex-col">
      {/* Top Header: NexaCore AI ($NXC), EN / हिंदी Toggle, Connect Phantom */}
      <TopNav
        onSelectHome={() => setActiveTab('scanner')}
        language={language}
        onToggleLanguage={setLanguage}
        wallet={wallet}
        onConnectPhantomClick={() => void handleConnectPhantomClick()}
      />

      {/* 4-Tab Switcher Bar Right Below Header */}
      <nav aria-label="Primary App Tabs" className="border-b border-slate-800/90 bg-[#090F1B]">
        <div
          className="mx-auto grid max-w-[1200px] grid-cols-2 lg:grid-cols-4 gap-2 px-4 py-3 sm:px-6"
          role="tablist"
        >
          {TOOL_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-cyan-500 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.3)]'
                    : 'border border-slate-800 bg-[#06090F] text-slate-300 hover:border-cyan-500/40 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
                {tab.id === 'swap' && (
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      isActive
                        ? 'bg-emerald-950 ring-2 ring-emerald-200/80'
                        : 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.85)]'
                    }`}
                    aria-label="Live"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6">
        <div>
          {activeTab === 'scanner' && (
            <ScamShieldTab
              addressInput={tokenAddressInput}
              onAddressInputChange={setTokenAddressInput}
              onRunScan={handleRequestTokenScan}
              report={securityReport}
              isLoading={isScanningToken}
              errorMsg={scanError}
              language={language}
              onQuickSwapToken={handleQuickSwapFromReport}
              onQuickBuyAmount={(rep, amt) => void handleQuickBuyAmount(rep, amt)}
              quickBuyLoadingAmount={quickBuyLoadingAmount}
              quickBuyReceipt={quickBuyReceipt}
              quickBuyError={quickBuyError}
              isDirectBuyHighlight={Boolean(
                directBuyAddress &&
                  securityReport &&
                  securityReport.address.toLowerCase() === directBuyAddress.toLowerCase()
              )}
              onOpenVipSwapModal={() => setIsWalletModalOpen(true)}
            />
          )}

          {activeTab === 'swap' && (
            <AllChainSwapTab
              wallet={wallet}
              prefillToken={prefillSwapToken}
              onFeeApproved={() => {}}
              onWalletConnected={(address) => {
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
              }}
              onSwapSuccess={(nxcReceived, burnedUsd) => {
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
              }}
            />
          )}

          {activeTab === 'tokenomics' && (
            <BuybackBurnTab
              totalBurnedUsdSession={totalBurnedUsdSession}
              wallet={wallet}
              onConnectPhantom={() => void handleConnectPhantomClick()}
            />
          )}

          {activeTab === 'vip' && (
            <VipAccessTab
              config={autoTradeConfig}
              onUpdateConfig={setAutoTradeConfig}
              onProtocolBurnRecorded={(burnUsd) =>
                setTotalBurnedUsdSession((prev) => prev + burnUsd)
              }
              wallet={wallet}
              isVipHolder={hasVipStatus}
              onOpenWalletModal={() => setIsWalletModalOpen(true)}
              onSwapNxc={handleOpenSwapNxc}
            />
          )}
        </div>

        {/* Compact 3-Row Teaser Feed */}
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
        onClose={() => {
          setIsWalletModalOpen(false);
          setPendingQuickBuy(null);
        }}
        wallet={wallet}
        onConnectRealWallet={handleConnectRealWallet}
        onConnectDemo={handleConnectDemo}
        onToggleVip={handleToggleVip}
        onDisconnect={() => setWallet(null)}
        onSwapNxc={handleOpenSwapNxc}
        pendingActionNotice={
          pendingQuickBuy
            ? `Connect Phantom to complete Buy ${pendingQuickBuy.solAmount} SOL of ${pendingQuickBuy.report.symbol} (0.5% Fee)`
            : null
        }
      />
    </div>
  );
}
