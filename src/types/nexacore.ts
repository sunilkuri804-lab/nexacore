export type ToolTab = 'scanner' | 'swap' | 'tokenomics' | 'vip';

export type Language = 'en' | 'hi';

export type ChainId = 'auto' | 'solana' | 'ethereum' | 'bsc' | 'base';

export type WalletProviderType = 'phantom' | 'metamask';

export interface ConnectedWallet {
  provider: WalletProviderType;
  providerName: string;
  address: string;
  chainLabel: string;
  nxcBalance: number;
  isVipHolder: boolean;
  isDemo: boolean;
  connectionMode?: 'extension' | 'mobile_session' | 'demo';
}

export interface DexScreenerPair {
  chainId: string;
  dexId: string;
  url: string;
  pairAddress: string;
  baseToken: {
    address: string;
    name: string;
    symbol: string;
  };
  quoteToken: {
    address: string;
    name: string;
    symbol: string;
  };
  priceNative?: string;
  priceUsd?: string;
  txns?: {
    h24?: {
      buys: number;
      sells: number;
    };
  };
  volume?: {
    h24?: number;
  };
  priceChange?: {
    h24?: number;
    h1?: number;
  };
  liquidity?: {
    usd?: number;
    base?: number;
    quote?: number;
  };
  fdv?: number;
  marketCap?: number;
  pairCreatedAt?: number;
  info?: {
    imageUrl?: string;
    websites?: { label: string; url: string }[];
    socials?: { type: string; url: string }[];
  };
}

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface SecurityCheckItem {
  id: string;
  labelEn: string;
  labelHi: string;
  detailEn: string;
  detailHi: string;
  status: 'pass' | 'warn' | 'fail';
}

export interface TokenSecurityReport {
  address: string;
  name: string;
  symbol: string;
  chainId: string;
  dexId: string;
  pairAddress: string;
  dexUrl: string;
  priceUsd: number;
  priceChange24h: number;
  volume24h: number;
  liquidityUsd: number;
  marketCapUsd: number;
  liquidityRatioPct: number;
  buys24h: number;
  sells24h: number;
  pairAgeDays: number;
  safetyScore: number;
  riskLevel: RiskLevel;
  entryVerdict: 'STRONG_BUY' | 'WAIT_WATCH' | 'AVOID';
  buySharePct: number;
  whaleMomentumEn: string;
  whaleMomentumHi: string;
  summaryEn: string;
  summaryHi: string;
  liquidityVerdictEn: string;
  liquidityVerdictHi: string;
  checks: SecurityCheckItem[];
  scannedAt: string;
  source: 'live' | 'fallback';
}

export interface WalletTradeRow {
  token: string;
  chain: string;
  entryUsd: number;
  exitUsd: number;
  pnlUsd: number;
  roiPct: number;
  holdDuration: string;
}

export interface WalletPnlReport {
  address: string;
  chainType: 'Solana' | 'EVM (ETH/BSC/Base)';
  winRatePct: number;
  estimatedPnlUsd: number;
  estimatedPnlPct: number;
  smartMoneyScore: number;
  totalTrades30d: number;
  avgHoldTime: string;
  archetypeEn: string;
  archetypeHi: string;
  verdictEn: string;
  verdictHi: string;
  topTrades: WalletTradeRow[];
  scannedAt: string;
}

export interface LiveFeedItem {
  id: string;
  type: 'scam' | 'opportunity';
  tokenSymbol: string;
  tokenName: string;
  contractAddress: string;
  chain: string;
  safetyScore: number;
  liquidityUsd: number;
  headlineEn: string;
  headlineHi: string;
  timestamp: string;
}

export type AutoTradeBudgetUnit = 'SOL' | 'USD';

export interface AutoTradeConfig {
  enabled: boolean;
  budgetAmount: number;
  budgetUnit: AutoTradeBudgetUnit;
  takeProfitPct: number;
  trailingStopBreakEven: boolean;
}

export interface AutoTradeLogEntry {
  id: string;
  timestamp: string;
  action: 'SCAN_SKIP' | 'AUTO_BUY' | 'AUTO_SELL';
  tokenSymbol: string;
  chain: string;
  safetyScore: number;
  tradeValueUsd: number;
  protocolFeeUsd: number;
  profitShareFeeUsd?: number;
  creatorPayoutUsd: number;
  aiTreasuryUsd: number;
  dailyBurnUsd: number;
  pnlUsd?: number;
  pnlPct?: number;
  note: string;
}

export interface QuickBuyReceipt {
  txHash: string;
  mode: 'onchain';
  routeLabel: string;
  solAmount: number;
  tokenSymbol: string;
  tokenAddress: string;
  estimatedTokens: number;
  feeSol: number;
  feeUsd: number;
  teamWalletUsd: number;
  burnUsd: number;
  destination: string;
  timestamp: string;
}

export interface SolanaBrowserProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isConnected?: boolean;
  publicKey?: { toString: () => string };
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toString: () => string } }>;
  disconnect?: () => Promise<void>;
  signMessage?: (message: Uint8Array, display?: string) => Promise<{ signature: Uint8Array }>;
  signAndSendTransaction?: (transaction: unknown) => Promise<{ signature: string }>;
}

export interface EvmBrowserProvider {
  isMetaMask?: boolean;
  isTrust?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

declare global {
  interface Window {
    phantom?: {
      solana?: SolanaBrowserProvider;
      ethereum?: EvmBrowserProvider;
    };
    solana?: SolanaBrowserProvider;
    solflare?: SolanaBrowserProvider;
    ethereum?: EvmBrowserProvider;
  }
}
