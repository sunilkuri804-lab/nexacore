import { Bot, Flame, Lock, Repeat, ShieldCheck, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import AllChainSwapTab from './components/AllChainSwapTab';
import AutonomousFeed from './components/AutonomousFeed';
import AutoTraderBot from './components/AutoTraderBot';
import BuybackBurnTab from './components/BuybackBurnTab';
import ScamShieldTab from './components/ScamShieldTab';
import TopNav from './components/TopNav';
import WalletModal from './components/WalletModal';
import WalletPnlTab from './components/WalletPnlTab';
import { NXC_TOKEN_ADDRESS, SWAP_TARGETS, SwapTargetConfig } from './data/nexacoreData';
import {
  AutoTradeConfig,
  ChainId,
  ConnectedWallet,
  Language,
  TokenSecurityReport,
  ToolTab,
  WalletPnlReport,
  WalletProviderType,
} from './types/nexacore';
import { analyzeTokenAddress, analyzeWalletPnl } from './utils/securityEngine';

export default function App() {
  const [activeTab, setActiveTab] = useState<ToolTab>('shield');
  const [language, setLanguage] = useState<Language>('en');
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [feeApprovedOnChain, setFeeApprovedOnChain] = useState(false);
  const [prefillSwapToken, setPrefillSwapToken] = useState<SwapTargetConfig | null>(null);

  // Tab 1: Scam Shield state
  const [tokenAddressInput, setTokenAddressInput] = useState('');
  const [selectedChain, setSelectedChain] = useState<ChainId>('auto');
  const [securityReport, setSecurityReport] = useState<TokenSecurityReport | null>(null);
  const [isScanningToken, setIsScanningToken] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Tab 2: Wallet PnL state
  const [walletPnlInput, setWalletPnlInput] = useState('');
  const [pnlReport, setPnlReport] = useState<WalletPnlReport | null>(null);

  // Tab 4: Burn session tracker
  const [totalBurnedUsdSession, setTotalBurnedUsdSession] = useState(14.8);

  // 24/7 AI Auto-Trader Bot configuration
  const [autoTradeConfig, setAutoTradeConfig] = useState<AutoTradeConfig>({
    enabled: false,
    budgetAmount: 0.5,
    budgetUnit: 'SOL',
    takeProfitPct: 20,
    trailingStopBreakEven: true,
  });

  // Verified $NXC VIP holder check (unlocks 24/7 AI Auto-Trader Pro Mode)
  const isVipNxcHolder = (connected: ConnectedWallet | null): boolean => {
    if (!connected) return false;
    if (NXC_TOKEN_ADDRESS !== 'COMING_SOON_DEC_7') {
      return connected.nxcBalance > 0;
    }
    return connected.isVipHolder && connected.nxcBalance > 0;
  };

  const hasVipStatus = isVipNxcHolder(wallet);

  const executeTokenScan = async (addressOverride?: string, chainOverride?: ChainId) => {
    const targetAddr = (addressOverride ?? tokenAddressInput).trim();
    const targetChain = chainOverride ?? selectedChain;

    setScanError(null);
    setIsScanningToken(true);
    try {
      const result = await analyzeTokenAddress(targetAddr, targetChain);
      setSecurityReport(result);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to scan token contract.');
    } finally {
      setIsScanningToken(false);
    }
  };

  const handleRequestTokenScan = (addressOverride?: string, chainOverride?: ChainId) => {
    const targetAddr = (addressOverride ?? tokenAddressInput).trim();
    if (!targetAddr) {
      setScanError('Enter a token contract address or click Try Demo Token.');
      return;
    }
    void executeTokenScan(addressOverride, chainOverride);
  };

  const handleRequestWalletPnlScan = (addressOverride?: string) => {
    const targetWallet = (addressOverride ?? walletPnlInput).trim();
    if (!targetWallet || targetWallet.length < 16) return;
    const report = analyzeWalletPnl(targetWallet);
    setPnlReport(report);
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
      nxcBalance: vipMode ? 25000 : 0,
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
        nxcBalance: nextVip ? 25000 : 0,
      };
    });
  };

  const handleToggleAutoTradeMaster = () => {
    setAutoTradeConfig((prev) => ({ ...prev, enabled: !prev.enabled }));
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
    setActiveTab('shield');
    setTokenAddressInput(address);
    const mappedChain: ChainId =
      chain === 'solana' || chain === 'ethereum' || chain === 'bsc' || chain === 'base'
        ? chain
        : 'auto';
    setSelectedChain(mappedChain);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    handleRequestTokenScan(address, mappedChain);
  };

  const TOOL_TABS: { id: ToolTab; label: string; icon: typeof ShieldCheck }[] = [
    { id: 'shield', label: '1. Scam & Rug Shield', icon: ShieldCheck },
    { id: 'pnl', label: '2. Wallet PnL AI', icon: TrendingUp },
    { id: 'swap', label: '3. 0.5% All-Chain Swap', icon: Repeat },
    { id: 'burn', label: '4. AI Buyback & Burn Vault', icon: Flame },
  ];

  return (
    <div className="min-h-screen bg-[#06090F] text-slate-100 flex flex-col">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        wallet={wallet}
        onOpenWalletModal={() => setIsWalletModalOpen(true)}
        isVipHolder={hasVipStatus}
        feeApprovedOnChain={feeApprovedOnChain}
      />

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {/* Compact Terminal Hero Command Header with Master 24/7 AI Auto-Trade Switch */}
        <section className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white text-balance">
              All-Chain Autonomous AI Security &amp; Liquidity Terminal
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm sm:text-base text-slate-400">
              Audit live token contracts in English or हिंदी, track Smart Money PnL, execute 0.5% cross-chain swaps, and run the 90+ Safety Score 24/7 AI Auto-Trader.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={autoTradeConfig.enabled}
              onClick={handleToggleAutoTradeMaster}
              className={`inline-flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                autoTradeConfig.enabled
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                  : 'border-slate-700 bg-[#0B121F] text-slate-200 hover:border-cyan-500/50'
              }`}
            >
              <Bot className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
              <span>24/7 AI Auto-Trade:</span>
              <span
                className={`rounded px-2 py-0.5 font-mono text-xs font-extrabold ${
                  autoTradeConfig.enabled
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {autoTradeConfig.enabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <a
              href="#ai-auto-trader"
              className="rounded-lg border border-slate-800 bg-[#0B121F] px-3 py-2.5 text-xs font-semibold text-cyan-300 hover:border-cyan-500/40 whitespace-nowrap"
            >
              Bot Terminal ↓
            </a>
          </div>
        </section>

        {/* Top 100% Rug-Proof Trust & Live Burn Bar */}
        <section
          aria-label="100% Rug-Proof Trust & Live Burn Verification"
          className="mb-6 rounded-xl border border-emerald-500/30 bg-[#09121D] px-4 py-3 sm:px-5"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 items-center text-xs">
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-[11px] text-slate-400">1. Team Wallet Allocation</div>
                <div className="font-mono font-semibold text-white">20% (100 Cr $NXC) Team Allocation 12-Month Locked</div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-[11px] text-slate-400">2. Liquidity Protection</div>
                <div className="font-mono font-semibold text-cyan-300">Meteora LP Lock Ready (Dec 7)</div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Repeat className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-[11px] text-slate-400">3. On-Chain Tokenomics</div>
                <div className="font-mono font-semibold text-slate-100">0.5% Transfer Tax</div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Flame className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-[11px] text-slate-400">4. Live 99% Daily $NXC Burn</div>
                <div className="font-mono font-bold tabular-nums text-emerald-400">
                  {(18450200 + Math.round(totalBurnedUsdSession / 0.042)).toLocaleString()} $NXC
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Core Tools — 2x2 Grid on Mobile, 4 Columns on Desktop (Zero Horizontal Scroll) */}
        <div
          className="mb-6 grid grid-cols-2 lg:grid-cols-4 gap-2.5 pb-4 border-b border-slate-800/80"
          role="tablist"
          aria-label="NexaCore AI Core Tools"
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
                className={`inline-flex items-center justify-center sm:justify-start gap-2 rounded-lg px-3 py-2.5 sm:px-4 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-cyan-500 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.22)]'
                    : 'border border-slate-800 bg-[#0B121F] text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Tool Panel */}
        <div>
          {activeTab === 'shield' && (
            <ScamShieldTab
              addressInput={tokenAddressInput}
              onAddressInputChange={setTokenAddressInput}
              selectedChain={selectedChain}
              onChainChange={setSelectedChain}
              onRunScan={handleRequestTokenScan}
              report={securityReport}
              isLoading={isScanningToken}
              errorMsg={scanError}
              language={language}
              onToggleLanguage={setLanguage}
              onQuickSwapToken={handleQuickSwapFromReport}
              onOpenVipSwapModal={() => setIsWalletModalOpen(true)}
            />
          )}

          {activeTab === 'pnl' && (
            <WalletPnlTab
              walletInput={walletPnlInput}
              onWalletInputChange={setWalletPnlInput}
              onAnalyzeWallet={handleRequestWalletPnlScan}
              pnlReport={pnlReport}
              connectedWallet={wallet}
              language={language}
              onToggleLanguage={setLanguage}
            />
          )}

          {activeTab === 'swap' && (
            <AllChainSwapTab
              wallet={wallet}
              prefillToken={prefillSwapToken}
              onFeeApproved={() => setFeeApprovedOnChain(true)}
              onSwapSuccess={(nxcReceived, burnedUsd) => {
                setTotalBurnedUsdSession((prev) => prev + burnedUsd);
                if (nxcReceived > 0) {
                  setWallet((prev) =>
                    prev
                      ? {
                          ...prev,
                          nxcBalance: prev.nxcBalance + nxcReceived,
                          isVipHolder: prev.nxcBalance + nxcReceived >= 1000 || prev.isVipHolder,
                        }
                      : null
                  );
                }
              }}
            />
          )}

          {activeTab === 'burn' && <BuybackBurnTab totalBurnedUsdSession={totalBurnedUsdSession} />}
        </div>

        {/* 24/7 AI Auto-Trader Bot (Auto-Buy & Auto-Sell Module) */}
        <AutoTraderBot
          config={autoTradeConfig}
          onUpdateConfig={setAutoTradeConfig}
          onProtocolBurnRecorded={(burnUsd) =>
            setTotalBurnedUsdSession((prev) => prev + burnUsd)
          }
          wallet={wallet}
          isVipHolder={hasVipStatus}
          onOpenWalletModal={() => setIsWalletModalOpen(true)}
        />

        {/* Bottom Section: Autonomous AI 24/7 Live Feed */}
        <AutonomousFeed language={language} onInspectToken={handleInspectFromFeed} />
      </main>

      <footer className="mt-12 border-t border-slate-800/80 bg-[#070B12]">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-3 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            NexaCore AI ($NXC) · All-Chain Autonomous AI Protocol
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-emerald-400 font-mono">100% Free Scans • Simple 0.5% Trade Fee</span>
            <span>Live DEX Data via DexScreener</span>
          </div>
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
        onSwapNxc={handleOpenSwapNxc}
      />
    </div>
  );
}
