import { LiveFeedItem } from '../types/nexacore';

export const NXC_TOKEN_ADDRESS = 'FrrC9bGLTF8ryKtiWEKhNTrPA2gKz3xUkbZVXfxzQGrG';
export const NXC_DEXSCREENER_URL = `https://dexscreener.com/solana/${NXC_TOKEN_ADDRESS}`;
export const NXC_JUPITER_SWAP_URL = `https://jup.ag/swap/SOL-${NXC_TOKEN_ADDRESS}`;
export const NXC_LIVE_STATUS_TEXT =
  'LIVE ON METEORA • 100% LP Locked • Mint & Freeze Revoked';

export const TEAM_SOL_WALLET = '9XEcqn4CfftDGx3DJLdHgPc7KoF9YPUgeQvHaBztCEt2';
export const TEAM_EVM_WALLET = '0x8deed14234e7fa1a5efbf4e6de2a7dfd19e56f1f';
export const BURN_ADDRESS = '1nc1nerator11111111111111111111111111111111';

export interface DemoTokenPreset {
  label: string;
  symbol: string;
  chain: string;
  address: string;
}

export const DEMO_TOKENS: DemoTokenPreset[] = [
  {
    label: '$NXC (Solana LIVE)',
    symbol: 'NXC',
    chain: 'solana',
    address: NXC_TOKEN_ADDRESS,
  },
  {
    label: 'BONK (Solana)',
    symbol: 'BONK',
    chain: 'solana',
    address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  },
  {
    label: 'WIF (Solana)',
    symbol: 'WIF',
    chain: 'solana',
    address: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  },
  {
    label: 'PEPE (Ethereum)',
    symbol: 'PEPE',
    chain: 'ethereum',
    address: '0x6982508145454Ce325dDbE47a25d4ec3d2311933',
  },
  {
    label: 'CAKE (BSC)',
    symbol: 'CAKE',
    chain: 'bsc',
    address: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82',
  },
  {
    label: 'BRETT (Base)',
    symbol: 'BRETT',
    chain: 'base',
    address: '0x532f27101965dd16442E59d40670FaF5eBB142E4',
  },
];

export const DEMO_WALLETS = [
  {
    label: 'Solana Smart Whale',
    address: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM',
  },
  {
    label: 'ETH Alpha Sniper',
    address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
  },
];

export type PayAsset = 'SOL' | 'USDC' | 'ETH' | 'BNB';

export const PAYMENT_WALLETS: Record<
  PayAsset,
  {
    address: string;
    amount: string;
    nativeAmount: string;
    usdValue: string;
    inrRange: string;
    network: string;
    walletType: 'solana' | 'evm';
    evmChainHex?: string;
  }
> = {
  SOL: {
    address: TEAM_SOL_WALLET,
    amount: '0.0018 SOL',
    nativeAmount: '0.0018',
    usdValue: '$0.30',
    inrRange: '₹26',
    network: 'Solana Mainnet',
    walletType: 'solana',
  },
  USDC: {
    address: TEAM_EVM_WALLET,
    amount: '0.30 USDC',
    nativeAmount: '0.30',
    usdValue: '$0.30',
    inrRange: '₹26',
    network: 'Base / ETH / BSC (ERC-20)',
    walletType: 'evm',
    evmChainHex: '0x2105',
  },
  ETH: {
    address: TEAM_EVM_WALLET,
    amount: '0.00010 ETH',
    nativeAmount: '0.00010',
    usdValue: '$0.30',
    inrRange: '₹26',
    network: 'Ethereum / Base',
    walletType: 'evm',
    evmChainHex: '0x1',
  },
  BNB: {
    address: TEAM_EVM_WALLET,
    amount: '0.00048 BNB',
    nativeAmount: '0.00048',
    usdValue: '$0.30',
    inrRange: '₹26',
    network: 'BNB Smart Chain',
    walletType: 'evm',
    evmChainHex: '0x38',
  },
};

export interface SwapAssetConfig {
  symbol: string;
  name: string;
  priceUsd: number;
  balance: number;
  chain: string;
  chainType: 'solana' | 'evm';
  lifiChainId: number;
  contractAddress: string;
}

export const SWAP_ASSETS: SwapAssetConfig[] = [
  {
    symbol: 'SOL',
    name: 'Solana',
    priceUsd: 184.2,
    balance: 4.85,
    chain: 'Solana',
    chainType: 'solana',
    lifiChainId: 1151111081099710,
    contractAddress: 'So11111111111111111111111111111111111111112',
  },
  {
    symbol: 'ETH',
    name: 'Ethereum',
    priceUsd: 3120.0,
    balance: 0.42,
    chain: 'Ethereum',
    chainType: 'evm',
    lifiChainId: 1,
    contractAddress: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  },
  {
    symbol: 'BNB',
    name: 'BNB Chain',
    priceUsd: 615.5,
    balance: 1.65,
    chain: 'BSC',
    chainType: 'evm',
    lifiChainId: 56,
    contractAddress: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
  },
  {
    symbol: 'USDC',
    name: 'USD Coin',
    priceUsd: 1.0,
    balance: 1250.0,
    chain: 'All-Chain',
    chainType: 'solana',
    lifiChainId: 8453,
    contractAddress: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  },
];

export interface SwapTargetConfig {
  symbol: string;
  name: string;
  priceUsd: number;
  chain: string;
  chainType: 'solana' | 'evm';
  lifiChainId: number;
  contractAddress: string;
}

export const SWAP_TARGETS: SwapTargetConfig[] = [
  {
    symbol: 'NXC',
    name: 'NexaCore AI',
    priceUsd: 0.042,
    chain: 'Solana',
    chainType: 'solana',
    lifiChainId: 1151111081099710,
    contractAddress: NXC_TOKEN_ADDRESS,
  },
  {
    symbol: 'BONK',
    name: 'Bonk Inu',
    priceUsd: 0.000032,
    chain: 'Solana',
    chainType: 'solana',
    lifiChainId: 1151111081099710,
    contractAddress: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  },
  {
    symbol: 'PEPE',
    name: 'Pepe Coin',
    priceUsd: 0.000019,
    chain: 'Ethereum',
    chainType: 'evm',
    lifiChainId: 1,
    contractAddress: '0x6982508145454Ce325dDbE47a25d4ec3d2311933',
  },
  {
    symbol: 'WIF',
    name: 'dogwifhat',
    priceUsd: 2.38,
    chain: 'Solana',
    chainType: 'solana',
    lifiChainId: 1151111081099710,
    contractAddress: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  },
  {
    symbol: 'BRETT',
    name: 'Brett (Base)',
    priceUsd: 0.145,
    chain: 'Base',
    chainType: 'evm',
    lifiChainId: 8453,
    contractAddress: '0x532f27101965dd16442E59d40670FaF5eBB142E4',
  },
];

export interface SolanaTradeTokenPreset {
  symbol: string;
  name: string;
  mint: string;
  decimals: number;
}

export const SOLANA_TRADE_TOKENS: SolanaTradeTokenPreset[] = [
  {
    symbol: 'NXC',
    name: 'NexaCore AI',
    mint: NXC_TOKEN_ADDRESS,
    decimals: 6,
  },
  {
    symbol: 'BONK',
    name: 'Bonk',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    decimals: 5,
  },
  {
    symbol: 'WIF',
    name: 'dogwifhat',
    mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    decimals: 6,
  },
  {
    symbol: 'JUP',
    name: 'Jupiter',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    decimals: 6,
  },
  {
    symbol: 'POPCAT',
    name: 'Popcat',
    mint: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr',
    decimals: 9,
  },
  {
    symbol: 'RAY',
    name: 'Raydium',
    mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    decimals: 6,
  },
  {
    symbol: 'PYTH',
    name: 'Pyth Network',
    mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
    decimals: 6,
  },
];

export const INITIAL_LIVE_FEED: LiveFeedItem[] = [
  {
    id: 'feed-1',
    type: 'opportunity',
    tokenSymbol: 'BONK',
    tokenName: 'Bonk',
    contractAddress: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    chain: 'Solana',
    safetyScore: 91,
    liquidityUsd: 8420000,
    headlineEn: 'Deep locked liquidity ($8.42M) and sustained buy-side order flow detected across Raydium pools.',
    headlineHi: 'Raydium पूल में गहरी लॉक्ड लिक्विडिटी ($8.42M) और मजबूत बाइंग ऑर्डर फ्लो का पता चला।',
    timestamp: 'Just now',
  },
  {
    id: 'feed-2',
    type: 'scam',
    tokenSymbol: 'PEPEAI2',
    tokenName: 'Pepe Neural Clone',
    contractAddress: '0x6982508145454Ce325dDbE47a25d4ec3d2311933',
    chain: 'Ethereum',
    safetyScore: 22,
    liquidityUsd: 4200,
    headlineEn: 'Critical Rug Alert: Unlocked LP (<1% of FDV) and asymmetric sell tax pattern flagged by AI engine.',
    headlineHi: 'गंभीर रग अलर्ट: अनलॉक्ड LP (FDV का 1% से कम) और असामान्य सेल टैक्स पैटर्न पाया गया।',
    timestamp: '1m ago',
  },
  {
    id: 'feed-3',
    type: 'opportunity',
    tokenSymbol: 'BRETT',
    tokenName: 'Brett',
    contractAddress: '0x532f27101965dd16442E59d40670FaF5eBB142E4',
    chain: 'Base',
    safetyScore: 86,
    liquidityUsd: 5190000,
    headlineEn: 'Smart Money cluster accumulated +$410K in 4h; liquidity-to-MCap ratio within healthy benchmark.',
    headlineHi: 'स्मार्ट मनी वॉलेट्स ने 4 घंटे में +$410K जमा किए; लिक्विडिटी और मार्केट कैप अनुपात संतुलित है।',
    timestamp: '3m ago',
  },
  {
    id: 'feed-4',
    type: 'scam',
    tokenSymbol: 'MOONX',
    tokenName: 'MoonX Protocol',
    contractAddress: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    chain: 'BSC',
    safetyScore: 31,
    liquidityUsd: 7900,
    headlineEn: 'Honeypot Risk: Top 3 deployer wallets hold 68% supply with recent liquidity drain warnings.',
    headlineHi: 'हनीपॉट जोखिम: टॉप 3 डेवलपर वॉलेट्स के पास 68% सप्लाई है और लिक्विडिटी कम होने के संकेत मिले।',
    timestamp: '5m ago',
  },
];

export const FEED_STREAM_TEMPLATES: Omit<LiveFeedItem, 'id' | 'timestamp'>[] = [
  {
    type: 'opportunity',
    tokenSymbol: 'WIF',
    tokenName: 'dogwifhat',
    contractAddress: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    chain: 'Solana',
    safetyScore: 89,
    liquidityUsd: 14200000,
    headlineEn: 'High-conviction whale inflow verified; zero mint authority and balanced 24h buy/sell ratio.',
    headlineHi: 'मजबूत व्हेल इनफ्लो सत्यापित; मिंट अथॉरिटी बंद है और 24 घंटे का बाय/सेल अनुपात संतुलित है।',
  },
  {
    type: 'scam',
    tokenSymbol: 'GROK99',
    tokenName: 'Grok 99X',
    contractAddress: '0x6982508145454Ce325dDbE47a25d4ec3d2311933',
    chain: 'Base',
    safetyScore: 18,
    liquidityUsd: 2650,
    headlineEn: 'Severe Rug Risk: Liquidity depth under $3K against $1.8M inflated FDV. Avoid entry.',
    headlineHi: 'अत्यधिक रग जोखिम: $1.8M नकली FDV की तुलना में लिक्विडिटी $3K से कम है। निवेश से बचें।',
  },
  {
    type: 'opportunity',
    tokenSymbol: 'PEPE',
    tokenName: 'Pepe',
    contractAddress: '0x6982508145454Ce325dDbE47a25d4ec3d2311933',
    chain: 'Ethereum',
    safetyScore: 94,
    liquidityUsd: 42500000,
    headlineEn: 'Institutional-grade Uniswap v3 pool stability and $110M+ 24h organic spot volume.',
    headlineHi: 'Uniswap v3 पूल में उच्च स्थिरता और 24 घंटे में $110M+ का ऑर्गेनिक स्पॉट वॉल्यूम दर्ज।',
  },
  {
    type: 'scam',
    tokenSymbol: 'SOLZILLA',
    tokenName: 'SolZilla Inu',
    contractAddress: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    chain: 'Solana',
    safetyScore: 27,
    liquidityUsd: 6100,
    headlineEn: 'Freeze Authority still active on SPL contract; sell transactions failing on simulated swap.',
    headlineHi: 'कॉन्ट्रैक्ट पर फ्रीज अथॉरिटी अभी भी सक्रिय है; सिमुलेटेड स्वैप में सेल ट्रांजेक्शन फेल हो रहे हैं।',
  },
];
