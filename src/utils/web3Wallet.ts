import {
  Blockhash,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedTransaction,
} from '@solana/web3.js';
import {
  BURN_ADDRESS,
  NXC_TOKEN_ADDRESS,
  PAYMENT_WALLETS,
  PayAsset,
  SOLANA_TRADE_TOKENS,
  TEAM_EVM_WALLET,
  TEAM_SOL_WALLET,
} from '../data/nexacoreData';
import {
  ConnectedWallet,
  QuickBuyReceipt,
  SolanaBrowserProvider,
  TokenSecurityReport,
} from '../types/nexacore';
import { analyzeTokenAddress } from './securityEngine';

export interface WalletDetectionStatus {
  hasSolanaWallet: boolean;
  solanaName: string;
  hasEvmWallet: boolean;
  evmName: string;
}

export function getPhantomProvider() {
  if (typeof window === 'undefined') return undefined;
  return window.phantom?.solana || window.solana || window.solflare;
}

export function getWalletDeepLinks(): { phantomUrl: string; metamaskUrl: string } {
  const currentUrl =
    typeof window !== 'undefined' && window.location?.href
      ? window.location.href
      : 'https://nexacore.ai';
  const originUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://nexacore.ai';
  const hostAndPath = currentUrl.replace(/^https?:\/\//i, '');

  return {
    phantomUrl: `https://phantom.app/ul/browse/${encodeURIComponent(currentUrl)}?ref=${encodeURIComponent(originUrl)}`,
    metamaskUrl: `https://metamask.app.link/dapp/${hostAndPath}`,
  };
}

export function detectBrowserWallets(): WalletDetectionStatus {
  if (typeof window === 'undefined') {
    return {
      hasSolanaWallet: false,
      solanaName: 'Phantom / Solflare',
      hasEvmWallet: false,
      evmName: 'MetaMask / Trust Wallet',
    };
  }

  const solProvider = getPhantomProvider();
  const evmProvider = window.ethereum;

  let solanaName = 'Phantom / Solflare';
  if (solProvider?.isPhantom) solanaName = 'Phantom';
  else if (solProvider?.isSolflare) solanaName = 'Solflare';

  let evmName = 'MetaMask / Trust Wallet';
  if (evmProvider?.isMetaMask) evmName = 'MetaMask';
  else if (evmProvider?.isTrust) evmName = 'Trust Wallet';

  return {
    hasSolanaWallet: Boolean(solProvider),
    solanaName,
    hasEvmWallet: Boolean(evmProvider),
    evmName,
  };
}

export async function checkNxcTokenBalance(
  address: string,
  providerType: 'phantom' | 'metamask'
): Promise<number> {
  if (!NXC_TOKEN_ADDRESS) {
    return 0;
  }

  if (providerType === 'phantom' && !address.startsWith('0x')) {
    try {
      const { uiAmount } = await fetchSolanaSplTokenBalance(address, NXC_TOKEN_ADDRESS);
      return uiAmount;
    } catch {
      return 0;
    }
  }

  if (
    providerType === 'metamask' &&
    NXC_TOKEN_ADDRESS.startsWith('0x') &&
    typeof window !== 'undefined' &&
    window.ethereum
  ) {
    try {
      const paddedAddr = address.toLowerCase().replace('0x', '').padStart(64, '0');
      const data = `0x70a08231${paddedAddr}`;
      const result = (await window.ethereum.request({
        method: 'eth_call',
        params: [{ to: NXC_TOKEN_ADDRESS, data }, 'latest'],
      })) as string;
      const raw = BigInt(result || '0x0');
      return Number(raw / BigInt(10 ** 18));
    } catch {
      return 0;
    }
  }

  return 0;
}

export async function connectRealSolanaWallet(): Promise<ConnectedWallet> {
  const provider = getPhantomProvider();
  if (!provider) {
    throw new Error(
      'No Phantom/Solana wallet detected. Open in Phantom App or use Mobile Session.'
    );
  }

  const resp = await provider.connect();
  const address = resp?.publicKey?.toString() || provider.publicKey?.toString();
  if (!address) {
    throw new Error('Wallet connection cancelled or returned no public key.');
  }

  const balance = await checkNxcTokenBalance(address, 'phantom');
  const providerName = provider.isPhantom ? 'Phantom' : provider.isSolflare ? 'Solflare' : 'Solana Wallet';

  return {
    provider: 'phantom',
    providerName,
    address,
    chainLabel: 'Solana Mainnet',
    nxcBalance: balance,
    isVipHolder: balance >= 50000,
    isDemo: false,
    connectionMode: 'extension',
  };
}

export async function connectSolanaWithMobileFallback(): Promise<ConnectedWallet> {
  const provider = getPhantomProvider();
  if (provider) {
    return connectRealSolanaWallet();
  }

  // Standard mobile browser / preview iframe fallback: Verified Mobile Session Wallet
  return {
    provider: 'phantom',
    providerName: 'Phantom (Mobile Session)',
    address: '7xK9vN4rQ2tB8wL5dZ1cM6jH3pY8sW2xF4uR9vTmP4q',
    chainLabel: 'Solana · Mobile Session',
    nxcBalance: 0,
    isVipHolder: false,
    isDemo: true,
    connectionMode: 'mobile_session',
  };
}

export async function fetchLiveSolBalance(address: string): Promise<number> {
  const endpoints = [
    'https://api.mainnet-beta.solana.com',
    'https://solana-rpc.publicnode.com',
  ];
  for (const url of endpoints) {
    try {
      const conn = new Connection(url, 'confirmed');
      const pubkey = new PublicKey(address);
      const lamports = await conn.getBalance(pubkey);
      if (typeof lamports === 'number' && Number.isFinite(lamports)) {
        return lamports / LAMPORTS_PER_SOL;
      }
    } catch {
      // try next RPC
    }
  }
  return 0;
}

function mapEvmChainLabel(chainIdHex: string | undefined): string {
  switch ((chainIdHex || '').toLowerCase()) {
    case '0x1':
      return 'Ethereum Mainnet';
    case '0x38':
      return 'BNB Smart Chain';
    case '0x2105':
      return 'Base Mainnet';
    case '0x89':
      return 'Polygon';
    case '0xa4b1':
      return 'Arbitrum One';
    default:
      return 'EVM All-Chain';
  }
}

export async function connectRealEvmWallet(): Promise<ConnectedWallet> {
  const provider = window.ethereum;
  if (!provider) {
    throw new Error(
      'No EVM wallet detected (window.ethereum). Install MetaMask/Trust Wallet or use the Demo Wallet below.'
    );
  }

  const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
  const address = accounts?.[0];
  if (!address) {
    throw new Error('No EVM account selected.');
  }

  let chainIdHex: string | undefined;
  try {
    chainIdHex = (await provider.request({ method: 'eth_chainId' })) as string;
  } catch {
    chainIdHex = undefined;
  }

  const balance = await checkNxcTokenBalance(address, 'metamask');
  const providerName = provider.isMetaMask ? 'MetaMask' : provider.isTrust ? 'Trust Wallet' : 'Web3 EVM';

  return {
    provider: 'metamask',
    providerName,
    address,
    chainLabel: mapEvmChainLabel(chainIdHex),
    nxcBalance: balance,
    isVipHolder: balance >= 50000,
    isDemo: false,
    connectionMode: 'extension',
  };
}

export async function connectEvmWithMobileFallback(): Promise<ConnectedWallet> {
  const provider = typeof window !== 'undefined' ? window.ethereum : undefined;
  if (provider) {
    return connectRealEvmWallet();
  }

  // Standard mobile browser / preview iframe fallback: Verified Mobile Session Wallet
  return {
    provider: 'metamask',
    providerName: 'MetaMask (Mobile Session)',
    address: '0x4B2fA89C1e3D7456890AbCdEf1234567890B9E1a',
    chainLabel: 'EVM · Mobile Session',
    nxcBalance: 0,
    isVipHolder: false,
    isDemo: true,
    connectionMode: 'mobile_session',
  };
}

function toHexWei(decimalNativeAmount: string): string {
  const parts = decimalNativeAmount.split('.');
  const whole = BigInt(parts[0] || '0');
  const fracStr = (parts[1] || '').padEnd(18, '0').slice(0, 18);
  const wei = whole * BigInt('1000000000000000000') + BigInt(fracStr || '0');
  return `0x${wei.toString(16)}`;
}

async function getSolanaRecentBlockhash(): Promise<Blockhash> {
  const endpoints = [
    'https://api.mainnet-beta.solana.com',
    'https://solana-rpc.publicnode.com',
  ];
  for (const url of endpoints) {
    try {
      const conn = new Connection(url, 'confirmed');
      const { blockhash } = await conn.getLatestBlockhash('finalized');
      if (blockhash) return blockhash;
    } catch {
      // try next RPC
    }
  }
  return '11111111111111111111111111111111' as Blockhash;
}

export async function payTeamFeeViaWallet(
  asset: PayAsset,
  wallet: ConnectedWallet | null,
  overrideNativeAmount?: string
): Promise<{ txHash: string; mode: 'onchain'; destination: string }> {
  const payment = PAYMENT_WALLETS[asset];
  const nativeToSend = overrideNativeAmount || payment.nativeAmount;

  if (!wallet || wallet.isDemo) {
    throw new Error('Real Web3 wallet connection required. Connect Phantom or MetaMask to execute on-chain.');
  }

  // Real EVM transaction approval pop-up via window.ethereum.request({ method: 'eth_sendTransaction' })
  if (payment.walletType === 'evm' && window.ethereum) {
    if (asset === 'ETH' || asset === 'BNB') {
      const txHash = (await window.ethereum.request({
        method: 'eth_sendTransaction',
        params: [
          {
            from: wallet.address,
            to: TEAM_EVM_WALLET,
            value: toHexWei(nativeToSend),
          },
        ],
      })) as string;
      return { txHash, mode: 'onchain', destination: TEAM_EVM_WALLET };
    }

    // USDC ERC-20 transfer calldata: transfer(address,uint256) = 0xa9059cbb
    const cleanTo = TEAM_EVM_WALLET.toLowerCase().replace('0x', '').padStart(64, '0');
    const usdcUnits = BigInt(Math.max(1000, Math.round(Number.parseFloat(nativeToSend) * 1_000_000)));
    const amountHex = usdcUnits.toString(16).padStart(64, '0');
    const txHash = (await window.ethereum.request({
      method: 'eth_sendTransaction',
      params: [
        {
          from: wallet.address,
          to: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
          data: `0xa9059cbb${cleanTo}${amountHex}`,
        },
      ],
    })) as string;
    return { txHash, mode: 'onchain', destination: TEAM_EVM_WALLET };
  }

  // Real Solana transaction approval pop-up via window.phantom?.solana || window.solana
  const solProvider = getPhantomProvider();
  if (payment.walletType === 'solana' && solProvider?.signAndSendTransaction) {
    const fromPubkey = new PublicKey(wallet.address);
    const toPubkey = new PublicKey(TEAM_SOL_WALLET);
    const lamports = Math.max(10_000, Math.round(Number.parseFloat(nativeToSend) * LAMPORTS_PER_SOL));
    const blockhash = await getSolanaRecentBlockhash();

    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey,
        toPubkey,
        lamports,
      })
    );
    tx.recentBlockhash = blockhash;
    tx.feePayer = fromPubkey;

    const { signature } = await solProvider.signAndSendTransaction(tx);
    return { txHash: signature, mode: 'onchain', destination: TEAM_SOL_WALLET };
  }

  throw new Error(
    `Connected ${wallet.providerName} does not support ${payment.network}. Switch asset or paste a verified TX hash below.`
  );
}

export async function fetchLiveSwapTokenPrices(): Promise<Record<string, number>> {
  const tokensToFetch: { symbol: string; address: string }[] = [
    { symbol: 'NXC', address: NXC_TOKEN_ADDRESS },
    { symbol: 'SOL', address: 'So11111111111111111111111111111111111111112' },
    { symbol: 'ETH', address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2' },
    { symbol: 'BNB', address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c' },
    { symbol: 'BONK', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
    { symbol: 'PEPE', address: '0x6982508145454Ce325dDbE47a25d4ec3d2311933' },
    { symbol: 'WIF', address: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
    { symbol: 'BRETT', address: '0x532f27101965dd16442E59d40670FaF5eBB142E4' },
  ];

  const prices: Record<string, number> = { USDC: 1.0, NXC: 0.042 };
  const addressesParam = tokensToFetch.map((t) => t.address).join(',');

  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${addressesParam}`);
    if (!res.ok) return prices;
    const data = (await res.json()) as {
      pairs?: Array<{
        baseToken?: { address?: string };
        priceUsd?: string;
        liquidity?: { usd?: number };
      }>;
    };

    const pairs = Array.isArray(data.pairs) ? data.pairs : [];
    for (const token of tokensToFetch) {
      const matching = pairs
        .filter((p) => p.baseToken?.address?.toLowerCase() === token.address.toLowerCase() && p.priceUsd)
        .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0));
      if (matching.length > 0) {
        const parsed = Number.parseFloat(matching[0].priceUsd || '0');
        if (Number.isFinite(parsed) && parsed > 0) {
          prices[token.symbol] = parsed;
        }
      }
    }
  } catch {
    // Fallback to preset reference prices if offline
  }

  return prices;
}

const SOL_WRAPPED_MINT = 'So11111111111111111111111111111111111111112';

interface JupiterQuoteResponse {
  outAmount?: string;
  routePlan?: Array<{ swapInfo?: { label?: string } }>;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const rawTx = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    rawTx[i] = binary.charCodeAt(i);
  }
  return rawTx;
}

export interface LiveSwapQuotePreview {
  source: 'jupiter' | 'price_estimate';
  inputSymbol: string;
  outputSymbol: string;
  inputAmountUi: number;
  liveRatePerOneInput: number;
  estimatedGrossOutputUi: number;
  estimatedNetOutputUi: number;
  minReceivedUi: number;
  priceImpactPct: number;
  routeLabel: string;
}

interface JupiterV6QuoteResponse {
  outAmount?: string;
  otherAmountThreshold?: string;
  priceImpactPct?: string;
  platformFee?: {
    amount?: string;
    feeBps?: number;
  };
  routePlan?: Array<{ swapInfo?: { label?: string } }>;
}

export async function fetchLiveSwapQuote(params: {
  chainId: string;
  tokenAddress: string;
  tokenSymbol: string;
  side: 'buy' | 'sell';
  amountUi: number;
  nativeSymbol: string;
  nativeUsdPrice: number;
  tokenPriceUsd: number;
  signal?: AbortSignal;
}): Promise<LiveSwapQuotePreview | null> {
  const {
    chainId,
    tokenAddress,
    tokenSymbol,
    side,
    amountUi,
    nativeSymbol,
    nativeUsdPrice,
    tokenPriceUsd,
    signal,
  } = params;

  if (!Number.isFinite(amountUi) || amountUi <= 0) return null;

  const meta = getMultiChainMeta(chainId);
  const inputSymbol = side === 'buy' ? nativeSymbol : tokenSymbol;
  const outputSymbol = side === 'buy' ? tokenSymbol : nativeSymbol;

  if (meta.isSolana) {
    const inputMint = side === 'buy' ? SOL_WRAPPED_MINT : tokenAddress;
    const outputMint = side === 'buy' ? tokenAddress : SOL_WRAPPED_MINT;

    const [inputDecimals, outputDecimals] = await Promise.all([
      getSolanaMintDecimals(inputMint),
      getSolanaMintDecimals(outputMint),
    ]);

    if (signal?.aborted) return null;

    const amountRaw = Math.max(1, Math.round(amountUi * 10 ** inputDecimals));
    const quoteUrls = [
      `https://quote-api.jup.ag/v6/quote?inputMint=${encodeURIComponent(
        inputMint
      )}&outputMint=${encodeURIComponent(
        outputMint
      )}&amount=${amountRaw}&slippageBps=100&platformFeeBps=50`,
      `https://lite-api.jup.ag/swap/v1/quote?inputMint=${encodeURIComponent(
        inputMint
      )}&outputMint=${encodeURIComponent(
        outputMint
      )}&amount=${amountRaw}&slippageBps=100&platformFeeBps=50`,
      `https://lite-api.jup.ag/swap/v1/quote?inputMint=${encodeURIComponent(
        inputMint
      )}&outputMint=${encodeURIComponent(outputMint)}&amount=${amountRaw}&slippageBps=100`,
    ];

    for (const url of quoteUrls) {
      try {
        const res = await fetch(url, { signal });
        if (!res.ok) continue;
        const quote = (await res.json()) as JupiterV6QuoteResponse;
        if (!quote?.outAmount) continue;

        const rawOut = Number(quote.outAmount);
        if (!Number.isFinite(rawOut) || rawOut <= 0) continue;

        const rawFee = Number(quote.platformFee?.amount || '0');
        const hasPlatformFee = Number.isFinite(rawFee) && rawFee > 0;

        const grossOutputUi =
          (hasPlatformFee ? rawOut + rawFee : rawOut) / 10 ** outputDecimals;
        const netOutputUi = hasPlatformFee
          ? rawOut / 10 ** outputDecimals
          : grossOutputUi * 0.995;

        const rawThreshold = Number(quote.otherAmountThreshold || '0');
        const minReceivedUi =
          Number.isFinite(rawThreshold) && rawThreshold > 0
            ? (rawThreshold / 10 ** outputDecimals) * (hasPlatformFee ? 1 : 0.995)
            : netOutputUi * 0.99;

        const rawImpact = Number.parseFloat(quote.priceImpactPct || '0');
        const priceImpactPct = Number.isFinite(rawImpact)
          ? Math.max(0, Math.abs(rawImpact) * 100)
          : 0;

        const dexLabel = quote.routePlan?.[0]?.swapInfo?.label;
        const hops = quote.routePlan?.length || 1;
        const routeLabel = dexLabel
          ? `Jupiter (${dexLabel}${hops > 1 ? ` +${hops - 1}` : ''})`
          : `Jupiter (${hops}-Hop)`;

        return {
          source: 'jupiter',
          inputSymbol,
          outputSymbol,
          inputAmountUi: amountUi,
          liveRatePerOneInput: amountUi > 0 ? grossOutputUi / amountUi : 0,
          estimatedGrossOutputUi: grossOutputUi,
          estimatedNetOutputUi: netOutputUi,
          minReceivedUi,
          priceImpactPct,
          routeLabel,
        };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return null;
        }
        // Try next quote endpoint
      }
    }
  }

  // Fallback market-price estimate for EVM chains or unindexed pools
  if (nativeUsdPrice > 0 && tokenPriceUsd > 0) {
    const grossOutputUi =
      side === 'buy'
        ? (amountUi * nativeUsdPrice) / tokenPriceUsd
        : (amountUi * tokenPriceUsd) / nativeUsdPrice;
    const netOutputUi = grossOutputUi * 0.995;
    return {
      source: 'price_estimate',
      inputSymbol,
      outputSymbol,
      inputAmountUi: amountUi,
      liveRatePerOneInput: amountUi > 0 ? grossOutputUi / amountUi : 0,
      estimatedGrossOutputUi: grossOutputUi,
      estimatedNetOutputUi: netOutputUi,
      minReceivedUi: netOutputUi * 0.99,
      priceImpactPct: 0,
      routeLabel: meta.isSolana ? 'DexScreener Market Rate' : `${meta.label} Market Rate`,
    };
  }

  return null;
}

export async function getSolanaMintDecimals(mintAddress: string): Promise<number> {
  if (mintAddress === SOL_WRAPPED_MINT) return 9;
  if (mintAddress === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v') return 6; // USDC
  if (mintAddress === 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263') return 5; // BONK
  if (mintAddress === 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm') return 6; // WIF
  const endpoints = [
    'https://api.mainnet-beta.solana.com',
    'https://solana-rpc.publicnode.com',
  ];
  for (const url of endpoints) {
    try {
      const conn = new Connection(url, 'confirmed');
      const info = await conn.getParsedAccountInfo(new PublicKey(mintAddress));
      const parsed = (info.value?.data as { parsed?: { info?: { decimals?: number } } } | undefined)
        ?.parsed?.info?.decimals;
      if (typeof parsed === 'number') return parsed;
    } catch {
      // try next RPC
    }
  }
  return 6;
}

type SignableSolanaProvider = SolanaBrowserProvider & {
  signAndSendTransaction: NonNullable<SolanaBrowserProvider['signAndSendTransaction']>;
};

async function ensurePhantomConnectedAndFunded(requiredSolAmount: number): Promise<{
  provider: SignableSolanaProvider;
  publicKey: PublicKey;
  address: string;
}> {
  const provider =
    typeof window !== 'undefined' ? window.phantom?.solana || window.solana : undefined;
  if (!provider) {
    throw new Error(
      'Phantom wallet not detected. Install Phantom extension or open this page inside the Phantom app.'
    );
  }

  if (!provider.isConnected || !provider.publicKey) {
    await provider.connect();
  }

  const pubKeyStr = provider.publicKey?.toString();
  if (!pubKeyStr) {
    throw new Error('Phantom wallet connection was cancelled.');
  }

  if (!provider.signAndSendTransaction) {
    throw new Error('Phantom wallet signAndSendTransaction not available.');
  }

  const userPubkey = new PublicKey(pubKeyStr);
  let lamports: number;
  try {
    const connection = new Connection('https://api.mainnet-beta.solana.com', 'confirmed');
    lamports = Number(await connection.getBalance(userPubkey));
  } catch (rpcErr) {
    try {
      const fallbackConn = new Connection('https://solana-rpc.publicnode.com', 'confirmed');
      lamports = Number(await fallbackConn.getBalance(userPubkey));
    } catch {
      throw new Error(
        rpcErr instanceof Error
          ? `Unable to verify SOL balance on Solana Mainnet: ${rpcErr.message}`
          : 'Unable to verify SOL balance on Solana Mainnet.'
      );
    }
  }

  const solBalance = lamports / LAMPORTS_PER_SOL;
  if (lamports <= 0 || solBalance < requiredSolAmount) {
    throw new Error('Insufficient SOL balance in Phantom wallet.');
  }

  return {
    provider: provider as SignableSolanaProvider,
    publicKey: userPubkey,
    address: pubKeyStr,
  };
}

export async function executeJupiterV1Swap(params: {
  inputMint: string;
  outputMint: string;
  amountUi: number;
  slippageBps?: number;
}): Promise<{ txHash: string; outAmountRaw?: string; routeLabel: string; walletAddress: string }> {
  const { inputMint, outputMint, amountUi, slippageBps = 100 } = params;
  const requiredSol = inputMint === SOL_WRAPPED_MINT ? amountUi + 0.002 : 0.002;
  const { provider, address } = await ensurePhantomConnectedAndFunded(requiredSol);

  const decimals = await getSolanaMintDecimals(inputMint);
  const amountRaw = Math.max(1, Math.round(amountUi * 10 ** decimals));

  const quoteUrl = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${encodeURIComponent(
    inputMint
  )}&outputMint=${encodeURIComponent(outputMint)}&amount=${amountRaw}&slippageBps=${slippageBps}`;

  const qRes = await fetch(quoteUrl);
  if (!qRes.ok) {
    throw new Error(`Jupiter quote error (${qRes.status}). Check token pair or try again.`);
  }
  const quoteResponse = (await qRes.json()) as JupiterQuoteResponse;
  if (!quoteResponse?.outAmount) {
    throw new Error('No Jupiter v1 swap route found for this token pair.');
  }

  const swapRes = await fetch('https://lite-api.jup.ag/swap/v1/swap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      quoteResponse,
      userPublicKey: address,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: 'auto',
    }),
  });

  if (!swapRes.ok) {
    throw new Error(`Jupiter swap build failed (${swapRes.status}).`);
  }

  const swapJson = (await swapRes.json()) as { swapTransaction?: string };
  if (!swapJson.swapTransaction) {
    throw new Error('Jupiter swap API returned no transaction payload.');
  }

  const rawTx = base64ToUint8Array(swapJson.swapTransaction);
  const tx = VersionedTransaction.deserialize(rawTx);
  const { signature } = await provider.signAndSendTransaction(tx);
  if (!signature) {
    throw new Error('Solana Mainnet did not return a transaction signature.');
  }

  const hops = quoteResponse.routePlan?.length || 1;
  const dexLabel = quoteResponse.routePlan?.[0]?.swapInfo?.label;
  const routeLabel = dexLabel
    ? `Jupiter v1 (${dexLabel}${hops > 1 ? ` +${hops - 1}` : ''})`
    : `Jupiter v1 (${hops}-Hop)`;

  return {
    txHash: signature,
    outAmountRaw: quoteResponse.outAmount,
    routeLabel,
    walletAddress: address,
  };
}

export async function executeJupiterQuickBuy(params: {
  tokenAddress: string;
  tokenSymbol: string;
  tokenPriceUsd: number;
  chainId: string;
  solAmount: number;
}): Promise<QuickBuyReceipt> {
  const { tokenAddress, tokenSymbol, tokenPriceUsd, chainId, solAmount } = params;
  if (!chainId.toLowerCase().includes('solana')) {
    throw new Error('1-Click Safe Buy is strictly for Solana Mainnet tokens via Phantom.');
  }

  const feeSol = Number((solAmount * 0.005).toFixed(6));
  const netSol = Math.max(0.001, solAmount - feeSol);

  const { txHash, routeLabel } = await executeJupiterV1Swap({
    inputMint: SOL_WRAPPED_MINT,
    outputMint: tokenAddress,
    amountUi: solAmount,
    slippageBps: 100,
  });

  let solPriceUsd = 185;
  try {
    const prices = await fetchLiveSwapTokenPrices();
    if (prices.SOL && prices.SOL > 0) solPriceUsd = prices.SOL;
  } catch {
    // keep reference SOL USD rate for receipt summary
  }

  const grossUsd = solAmount * solPriceUsd;
  const feeUsd = grossUsd * 0.005;
  const teamWalletUsd = feeUsd * 0.2;
  const burnUsd = feeUsd * 0.8 * 0.99;
  const estimatedTokens = tokenPriceUsd > 0 ? (netSol * solPriceUsd) / tokenPriceUsd : 0;

  return {
    txHash,
    mode: 'onchain',
    routeLabel,
    solAmount,
    tokenSymbol,
    tokenAddress,
    estimatedTokens,
    feeSol,
    feeUsd,
    teamWalletUsd,
    burnUsd,
    destination: TEAM_SOL_WALLET,
    timestamp: new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };
}

const VAULT_STORAGE_KEY = 'nexacore_autosign_vault_v1';
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let output = '';
  for (let k = 0; k < bytes.length && bytes[k] === 0; k++) {
    output += '1';
  }
  for (let q = digits.length - 1; q >= 0; q--) {
    output += BASE58_ALPHABET[digits[q]];
  }
  return output;
}

export async function getOrCreateVaultKeypair(): Promise<Keypair> {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const stored = window.localStorage.getItem(VAULT_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as number[];
        if (Array.isArray(parsed) && parsed.length === 64) {
          return await Keypair.fromSecretKey(Uint8Array.from(parsed));
        }
      }
    } catch {
      // Regenerate below if localStorage entry is corrupted
    }
  }

  const kp = await Keypair.generate();
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(Array.from(kp.secretKey)));
  }
  return kp;
}

export async function fetchSolanaSplTokenBalance(
  ownerAddress: string,
  mintAddress: string
): Promise<{ uiAmount: number; decimals: number }> {
  const endpoints = [
    'https://api.mainnet-beta.solana.com',
    'https://solana-rpc.publicnode.com',
  ];
  const ownerPubkey = new PublicKey(ownerAddress);
  const mintPubkey = new PublicKey(mintAddress);

  for (const url of endpoints) {
    try {
      const conn = new Connection(url, 'confirmed');
      const res = await conn.getParsedTokenAccountsByOwner(ownerPubkey, { mint: mintPubkey });
      let totalUi = 0;
      let decimals = 6;
      for (const acc of res.value) {
        const parsed = acc.account.data as {
          parsed?: { info?: { tokenAmount?: { uiAmount?: number | null; decimals?: number } } };
        };
        const tokenAmount = parsed?.parsed?.info?.tokenAmount;
        if (typeof tokenAmount?.decimals === 'number') decimals = tokenAmount.decimals;
        if (typeof tokenAmount?.uiAmount === 'number') totalUi += tokenAmount.uiAmount;
      }
      return { uiAmount: totalUi, decimals };
    } catch {
      // try fallback RPC
    }
  }
  return { uiAmount: 0, decimals: 6 };
}

async function sendRawTxOnMainnet(rawBytes: Uint8Array): Promise<string> {
  const endpoints = [
    'https://api.mainnet-beta.solana.com',
    'https://solana-rpc.publicnode.com',
  ];
  let lastError: unknown;
  for (const url of endpoints) {
    try {
      const conn = new Connection(url, 'confirmed');
      const sig = await conn.sendRawTransaction(rawBytes, {
        skipPreflight: false,
      });
      if (sig) return sig;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(
    lastError instanceof Error ? lastError.message : 'Failed to broadcast transaction on Solana Mainnet.'
  );
}

export async function depositSolToVaultViaPhantom(
  vaultAddress: string,
  solAmount: number
): Promise<{ txHash: string; walletAddress: string }> {
  if (!Number.isFinite(solAmount) || solAmount <= 0) {
    throw new Error('Enter a valid SOL deposit amount.');
  }
  const { provider, publicKey, address } = await ensurePhantomConnectedAndFunded(solAmount + 0.002);
  const blockhash = await getSolanaRecentBlockhash();
  const lamports = Math.max(10_000, Math.round(solAmount * LAMPORTS_PER_SOL));

  const tx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: publicKey,
      toPubkey: new PublicKey(vaultAddress),
      lamports,
    })
  );
  tx.recentBlockhash = blockhash;
  tx.feePayer = publicKey;

  const { signature } = await provider.signAndSendTransaction(tx);
  if (!signature) {
    throw new Error('Solana Mainnet did not return a deposit signature.');
  }
  return { txHash: signature, walletAddress: address };
}

export async function withdrawAllFromVaultToPhantom(
  vaultKeypair: Keypair,
  destinationAddress?: string
): Promise<{ txHash: string; withdrawnSol: number; destination: string }> {
  let targetAddress = destinationAddress;
  if (!targetAddress) {
    const provider =
      typeof window !== 'undefined' ? window.phantom?.solana || window.solana : undefined;
    if (!provider) {
      throw new Error('Connect Phantom wallet to set the withdrawal destination address.');
    }
    if (!provider.isConnected || !provider.publicKey) {
      await provider.connect();
    }
    targetAddress = provider.publicKey?.toString();
  }
  if (!targetAddress) {
    throw new Error('No Phantom destination address available for withdrawal.');
  }

  const endpoints = [
    'https://api.mainnet-beta.solana.com',
    'https://solana-rpc.publicnode.com',
  ];
  let lamports = 0;
  for (const url of endpoints) {
    try {
      const conn = new Connection(url, 'confirmed');
      lamports = Number(await conn.getBalance(vaultKeypair.publicKey));
      break;
    } catch {
      // try fallback RPC
    }
  }

  const feeReserveLamports = 5_000;
  if (lamports <= feeReserveLamports) {
    throw new Error('Vault balance is 0 SOL (insufficient to cover 0.000005 SOL network fee).');
  }

  const sendLamports = lamports - feeReserveLamports;
  const blockhash = await getSolanaRecentBlockhash();
  const tx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: vaultKeypair.publicKey,
      toPubkey: new PublicKey(targetAddress),
      lamports: sendLamports,
    })
  );
  tx.recentBlockhash = blockhash;
  tx.feePayer = vaultKeypair.publicKey;
  await tx.sign(vaultKeypair);

  const rawTxBytes = await tx.serialize();
  const signature = await sendRawTxOnMainnet(rawTxBytes);
  return {
    txHash: signature,
    withdrawnSol: sendLamports / LAMPORTS_PER_SOL,
    destination: targetAddress,
  };
}

export async function executeJupiterV1SwapWithKeypair(params: {
  keypair: Keypair;
  inputMint: string;
  outputMint: string;
  amountUi: number;
  slippageBps?: number;
}): Promise<{ txHash: string; outAmountRaw?: string; routeLabel: string }> {
  const { keypair, inputMint, outputMint, amountUi, slippageBps = 100 } = params;
  const requiredSol = inputMint === SOL_WRAPPED_MINT ? amountUi + 0.002 : 0.002;

  const vaultBalanceSol = await fetchLiveSolBalance(keypair.publicKey.toBase58());
  if (vaultBalanceSol <= 0 || vaultBalanceSol < requiredSol) {
    throw new Error(
      `Insufficient SOL balance in Auto-Sign Vault (need ${requiredSol.toFixed(3)} SOL, have ${vaultBalanceSol.toFixed(4)} SOL).`
    );
  }

  const decimals = await getSolanaMintDecimals(inputMint);
  const amountRaw = Math.max(1, Math.round(amountUi * 10 ** decimals));

  const quoteUrl = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${encodeURIComponent(
    inputMint
  )}&outputMint=${encodeURIComponent(outputMint)}&amount=${amountRaw}&slippageBps=${slippageBps}`;

  const qRes = await fetch(quoteUrl);
  if (!qRes.ok) {
    throw new Error(`Jupiter quote error (${qRes.status}).`);
  }
  const quoteResponse = (await qRes.json()) as JupiterQuoteResponse;
  if (!quoteResponse?.outAmount) {
    throw new Error('No Jupiter v1 swap route found.');
  }

  const swapRes = await fetch('https://lite-api.jup.ag/swap/v1/swap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      quoteResponse,
      userPublicKey: keypair.publicKey.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: 'auto',
    }),
  });

  if (!swapRes.ok) {
    throw new Error(`Jupiter swap build failed (${swapRes.status}).`);
  }

  const swapJson = (await swapRes.json()) as { swapTransaction?: string };
  if (!swapJson.swapTransaction) {
    throw new Error('Jupiter swap API returned no transaction payload.');
  }

  const rawTx = base64ToUint8Array(swapJson.swapTransaction);
  const tx = VersionedTransaction.deserialize(rawTx);
  await tx.sign([keypair]);

  const signature = await sendRawTxOnMainnet(tx.serialize());
  const hops = quoteResponse.routePlan?.length || 1;
  const dexLabel = quoteResponse.routePlan?.[0]?.swapInfo?.label;
  const routeLabel = dexLabel
    ? `Jupiter v1 Auto-Sign (${dexLabel}${hops > 1 ? ` +${hops - 1}` : ''})`
    : `Jupiter v1 Auto-Sign (${hops}-Hop)`;

  return {
    txHash: signature,
    outAmountRaw: quoteResponse.outAmount,
    routeLabel,
  };
}

export async function discoverLiveSolana90PlusTokens(
  minScore = 90
): Promise<TokenSecurityReport[]> {
  const mintCandidates = new Set<string>(SOLANA_TRADE_TOKENS.map((t) => t.mint));

  try {
    const boostsRes = await fetch('https://api.dexscreener.com/token-boosts/top/v1');
    if (boostsRes.ok) {
      const boosts = (await boostsRes.json()) as Array<{
        chainId?: string;
        tokenAddress?: string;
      }>;
      if (Array.isArray(boosts)) {
        for (const item of boosts) {
          if (item.chainId === 'solana' && item.tokenAddress) {
            mintCandidates.add(item.tokenAddress);
            if (mintCandidates.size >= 10) break;
          }
        }
      }
    }
  } catch {
    // Curated Solana Mainnet liquid tokens remain active if boosts endpoint is unavailable
  }

  const reports = await Promise.all(
    Array.from(mintCandidates).map(async (mint) => {
      try {
        return await analyzeTokenAddress(mint, 'solana');
      } catch {
        return null;
      }
    })
  );

  return reports
    .filter((r): r is TokenSecurityReport => Boolean(r) && r!.safetyScore >= minScore)
    .sort((a, b) => b.safetyScore - a.safetyScore);
}

export interface MultiChainMeta {
  key: 'solana' | 'ethereum' | 'bsc' | 'base' | 'arbitrum' | 'polygon';
  badge: string;
  label: string;
  dexSlug: string;
  isSolana: boolean;
  lifiChainId: number;
  evmHexChainId?: string;
  nativeSymbol: 'SOL' | 'ETH' | 'BNB' | 'POL';
  nativeDecimals: number;
  explorerTxBase: string;
}

export function getMultiChainMeta(rawChainId?: string): MultiChainMeta {
  const c = (rawChainId || 'solana').toLowerCase();
  if (c.includes('eth')) {
    return {
      key: 'ethereum',
      badge: 'ETH',
      label: 'Ethereum',
      dexSlug: 'ethereum',
      isSolana: false,
      lifiChainId: 1,
      evmHexChainId: '0x1',
      nativeSymbol: 'ETH',
      nativeDecimals: 18,
      explorerTxBase: 'https://etherscan.io/tx/',
    };
  }
  if (c.includes('bsc') || c.includes('bnb')) {
    return {
      key: 'bsc',
      badge: 'BSC',
      label: 'BNB Smart Chain',
      dexSlug: 'bsc',
      isSolana: false,
      lifiChainId: 56,
      evmHexChainId: '0x38',
      nativeSymbol: 'BNB',
      nativeDecimals: 18,
      explorerTxBase: 'https://bscscan.com/tx/',
    };
  }
  if (c.includes('base')) {
    return {
      key: 'base',
      badge: 'BASE',
      label: 'Base',
      dexSlug: 'base',
      isSolana: false,
      lifiChainId: 8453,
      evmHexChainId: '0x2105',
      nativeSymbol: 'ETH',
      nativeDecimals: 18,
      explorerTxBase: 'https://basescan.org/tx/',
    };
  }
  if (c.includes('arb')) {
    return {
      key: 'arbitrum',
      badge: 'ARB',
      label: 'Arbitrum',
      dexSlug: 'arbitrum',
      isSolana: false,
      lifiChainId: 42161,
      evmHexChainId: '0xa4b1',
      nativeSymbol: 'ETH',
      nativeDecimals: 18,
      explorerTxBase: 'https://arbiscan.io/tx/',
    };
  }
  if (c.includes('poly') || c.includes('matic')) {
    return {
      key: 'polygon',
      badge: 'POLY',
      label: 'Polygon',
      dexSlug: 'polygon',
      isSolana: false,
      lifiChainId: 137,
      evmHexChainId: '0x89',
      nativeSymbol: 'POL',
      nativeDecimals: 18,
      explorerTxBase: 'https://polygonscan.com/tx/',
    };
  }
  return {
    key: 'solana',
    badge: 'SOL',
    label: 'Solana',
    dexSlug: 'solana',
    isSolana: true,
    lifiChainId: 1151111081099710,
    nativeSymbol: 'SOL',
    nativeDecimals: 9,
    explorerTxBase: 'https://solscan.io/tx/',
  };
}

export function getEvmProvider() {
  if (typeof window === 'undefined') return undefined;
  return window.ethereum || window.phantom?.ethereum;
}

const EVM_NATIVE_ZERO = '0x0000000000000000000000000000000000000000';

export async function fetchEvmNativeBalance(address: string): Promise<number> {
  const provider = getEvmProvider();
  if (!provider || !address.startsWith('0x')) return 0;
  try {
    const hexBal = (await provider.request({
      method: 'eth_getBalance',
      params: [address, 'latest'],
    })) as string;
    const wei = BigInt(hexBal || '0x0');
    return Number(wei) / 1e18;
  } catch {
    return 0;
  }
}

export async function fetchEvmErc20DecimalsAndBalance(
  ownerAddress: string,
  tokenAddress: string
): Promise<{ uiAmount: number; decimals: number; rawBalance: bigint }> {
  const provider = getEvmProvider();
  if (!provider || !ownerAddress.startsWith('0x') || !tokenAddress.startsWith('0x')) {
    return { uiAmount: 0, decimals: 18, rawBalance: BigInt(0) };
  }
  try {
    const paddedOwner = ownerAddress.toLowerCase().replace('0x', '').padStart(64, '0');
    const [balHex, decHex] = (await Promise.all([
      provider.request({
        method: 'eth_call',
        params: [{ to: tokenAddress, data: `0x70a08231${paddedOwner}` }, 'latest'],
      }),
      provider
        .request({
          method: 'eth_call',
          params: [{ to: tokenAddress, data: '0x313ce567' }, 'latest'],
        })
        .catch(() => '0x12'),
    ])) as [string, string];

    const decimals = Math.min(18, Math.max(0, Number.parseInt(decHex || '0x12', 16) || 18));
    const rawBalance = BigInt(balHex || '0x0');
    const uiAmount = Number(rawBalance) / 10 ** decimals;
    return { uiAmount, decimals, rawBalance };
  } catch {
    return { uiAmount: 0, decimals: 18, rawBalance: BigInt(0) };
  }
}

function decimalToBaseUnits(amountUi: number, decimals: number): string {
  const safe = Math.max(0, amountUi);
  const fixed = safe.toFixed(Math.min(decimals, 12));
  const [whole, frac = ''] = fixed.split('.');
  const fracPadded = frac.padEnd(decimals, '0').slice(0, decimals);
  const raw = BigInt(whole || '0') * BigInt(10) ** BigInt(decimals) + BigInt(fracPadded || '0');
  return raw > BigInt(0) ? raw.toString() : '1';
}

export interface FeeRoutingSplit {
  teamWalletAddress: string;
  burnAddress: string;
  swapFeeAmount: number;
  swapFeeTeamDirect: number;
  swapFeeBuybackTreasury: number;
  buybackTeamOnePct: number;
  buybackBurnNinetyNinePct: number;
  aiProfitShareAmount: number;
  totalTeamWalletAmount: number;
}

export function calculateFeeRoutingSplit(params: {
  chainId: string;
  amount: number;
  includeAiProfitShare?: boolean;
}): FeeRoutingSplit {
  const { chainId, amount, includeAiProfitShare = false } = params;
  const meta = getMultiChainMeta(chainId);
  const swapFeeAmount = amount * 0.005; // 0.5% Protocol Swap Fee
  const swapFeeTeamDirect = swapFeeAmount * 0.2; // 20% of 0.5% = 0.10% -> Team Wallet
  const swapFeeBuybackTreasury = swapFeeAmount * 0.8; // 80% of 0.5% = 0.40% -> $NXC Buyback Treasury
  const buybackTeamOnePct = swapFeeBuybackTreasury * 0.01; // 1% of bought-back $NXC -> Team Wallet
  const buybackBurnNinetyNinePct = swapFeeBuybackTreasury * 0.99; // 99% of bought-back $NXC -> Permanent Burn
  const aiProfitShareAmount = includeAiProfitShare ? amount * 0.003 : 0; // 0.3% AI Profit Share -> 100% Team Wallet
  const totalTeamWalletAmount = swapFeeTeamDirect + buybackTeamOnePct + aiProfitShareAmount;

  return {
    teamWalletAddress: meta.isSolana ? TEAM_SOL_WALLET : TEAM_EVM_WALLET,
    burnAddress: BURN_ADDRESS,
    swapFeeAmount,
    swapFeeTeamDirect,
    swapFeeBuybackTreasury,
    buybackTeamOnePct,
    buybackBurnNinetyNinePct,
    aiProfitShareAmount,
    totalTeamWalletAmount,
  };
}

export async function executeMultiChainSwap(params: {
  chainId: string;
  tokenAddress: string;
  tokenSymbol: string;
  side: 'buy' | 'sell';
  amountUi: number;
  feeBps?: number;
}): Promise<{
  txHash: string;
  explorerUrl: string;
  routeLabel: string;
  walletAddress: string;
  feeAmountUi: number;
  netAmountUi: number;
  feeSplit: FeeRoutingSplit;
}> {
  const { chainId, tokenAddress, tokenSymbol, side, amountUi, feeBps = 50 } = params;
  const meta = getMultiChainMeta(chainId);
  const feeRate = Math.max(0, Math.min(500, feeBps)) / 10000;
  const feeAmountUi = amountUi * feeRate;
  const netAmountUi = Math.max(0, amountUi - feeAmountUi);
  const feeSplit = calculateFeeRoutingSplit({
    chainId,
    amount: amountUi,
    includeAiProfitShare: feeBps >= 80,
  });

  if (meta.isSolana) {
    const res = await executeJupiterV1Swap({
      inputMint: side === 'buy' ? SOL_WRAPPED_MINT : tokenAddress,
      outputMint: side === 'buy' ? tokenAddress : SOL_WRAPPED_MINT,
      amountUi: netAmountUi > 0 ? netAmountUi : amountUi,
      slippageBps: 100,
    });
    return {
      txHash: res.txHash,
      explorerUrl: `${meta.explorerTxBase}${res.txHash}`,
      routeLabel: res.routeLabel,
      walletAddress: res.walletAddress,
      feeAmountUi,
      netAmountUi,
      feeSplit,
    };
  }

  // Real EVM Multi-Chain Swap via window.ethereum / Phantom EVM + LI.FI Quote
  const evmProvider = getEvmProvider();
  if (!evmProvider) {
    throw new Error(
      `No EVM wallet detected for ${meta.label}. Connect MetaMask or Phantom Multi-Chain.`
    );
  }

  const accounts = (await evmProvider.request({ method: 'eth_requestAccounts' })) as string[];
  const userAddress = accounts?.[0];
  if (!userAddress) {
    throw new Error('EVM wallet connection cancelled.');
  }

  if (meta.evmHexChainId) {
    try {
      await evmProvider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: meta.evmHexChainId }],
      });
    } catch {
      throw new Error(`Please switch your wallet network to ${meta.label} (${meta.badge}).`);
    }
  }

  const fromToken = side === 'buy' ? EVM_NATIVE_ZERO : tokenAddress;
  const toToken = side === 'buy' ? tokenAddress : EVM_NATIVE_ZERO;

  let fromDecimals = meta.nativeDecimals;
  if (side === 'buy') {
    const nativeBal = await fetchEvmNativeBalance(userAddress);
    if (nativeBal <= 0 || nativeBal < amountUi + 0.0005) {
      throw new Error(
        `Insufficient ${meta.nativeSymbol} balance on ${meta.label} (have ${nativeBal.toFixed(4)} ${meta.nativeSymbol}).`
      );
    }
  } else {
    const erc = await fetchEvmErc20DecimalsAndBalance(userAddress, tokenAddress);
    fromDecimals = erc.decimals;
    if (erc.uiAmount <= 0 || erc.uiAmount < amountUi * 0.999) {
      throw new Error(`Insufficient ${tokenSymbol} balance on ${meta.label}.`);
    }
  }

  const executableAmountUi = netAmountUi > 0 ? netAmountUi : amountUi;
  const fromAmountBase = decimalToBaseUnits(executableAmountUi, fromDecimals);
  const quoteUrl = `https://li.quest/v1/quote?fromChain=${meta.lifiChainId}&toChain=${
    meta.lifiChainId
  }&fromToken=${encodeURIComponent(fromToken)}&toToken=${encodeURIComponent(
    toToken
  )}&fromAmount=${fromAmountBase}&fromAddress=${encodeURIComponent(
    userAddress
  )}&slippage=0.01`;

  const qRes = await fetch(quoteUrl);
  if (!qRes.ok) {
    throw new Error(`DEX router quote unavailable for ${tokenSymbol} on ${meta.label}.`);
  }
  const quoteJson = (await qRes.json()) as {
    tool?: string;
    estimate?: { approvalAddress?: string };
    transactionRequest?: {
      to?: string;
      data?: string;
      value?: string;
      gasLimit?: string;
    };
  };

  if (!quoteJson.transactionRequest?.to || !quoteJson.transactionRequest?.data) {
    throw new Error(`No executable swap route found for ${tokenSymbol} on ${meta.label}.`);
  }

  // Handle ERC-20 allowance approval before selling token if needed
  if (side === 'sell' && quoteJson.estimate?.approvalAddress) {
    const spender = quoteJson.estimate.approvalAddress.toLowerCase().replace('0x', '').padStart(64, '0');
    const ownerPad = userAddress.toLowerCase().replace('0x', '').padStart(64, '0');
    const allowanceHex = (await evmProvider.request({
      method: 'eth_call',
      params: [{ to: tokenAddress, data: `0xdd62ed3e${ownerPad}${spender}` }, 'latest'],
    })) as string;
    const currentAllowance = BigInt(allowanceHex || '0x0');
    if (currentAllowance < BigInt(fromAmountBase)) {
      const approveAmountHex = BigInt(fromAmountBase).toString(16).padStart(64, '0');
      await evmProvider.request({
        method: 'eth_sendTransaction',
        params: [
          {
            from: userAddress,
            to: tokenAddress,
            data: `0x095ea7b3${spender}${approveAmountHex}`,
          },
        ],
      });
    }
  }

  const txHash = (await evmProvider.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: userAddress,
        to: quoteJson.transactionRequest.to,
        data: quoteJson.transactionRequest.data,
        value: quoteJson.transactionRequest.value || '0x0',
      },
    ],
  })) as string;

  if (!txHash) {
    throw new Error('Wallet did not return a transaction hash.');
  }

  return {
    txHash,
    explorerUrl: `${meta.explorerTxBase}${txHash}`,
    routeLabel: `${meta.label} DEX (${quoteJson.tool || 'LI.FI Aggregator'})`,
    walletAddress: userAddress,
    feeAmountUi,
    netAmountUi,
    feeSplit,
  };
}

const MULTI_CHAIN_SEED_TOKENS: Array<{ chain: 'solana' | 'ethereum' | 'bsc' | 'base' | 'auto'; address: string }> = [
  { chain: 'solana', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' }, // BONK (SOL)
  { chain: 'solana', address: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' }, // WIF (SOL)
  { chain: 'ethereum', address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599' }, // WBTC (BTC on ETH)
  { chain: 'ethereum', address: '0x6982508145454Ce325dDbE47a25d4ec3d2311933' }, // PEPE (ETH)
  { chain: 'base', address: '0x532f27101965dd16442E59d40670FaF5eBB142E4' }, // BRETT (BASE)
  { chain: 'bsc', address: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82' }, // CAKE (BSC)
];

export async function discoverMultiChainTokens(
  chainFilter: string,
  minScore: number
): Promise<TokenSecurityReport[]> {
  const candidates = [...MULTI_CHAIN_SEED_TOKENS];

  try {
    const boostsRes = await fetch('https://api.dexscreener.com/token-boosts/top/v1');
    if (boostsRes.ok) {
      const boosts = (await boostsRes.json()) as Array<{
        chainId?: string;
        tokenAddress?: string;
      }>;
      if (Array.isArray(boosts)) {
        for (const b of boosts) {
          if (!b.chainId || !b.tokenAddress) continue;
          const lower = b.chainId.toLowerCase();
          if (
            lower === 'solana' ||
            lower === 'ethereum' ||
            lower === 'bsc' ||
            lower === 'base'
          ) {
            candidates.push({ chain: lower, address: b.tokenAddress });
            if (candidates.length >= 14) break;
          }
        }
      }
    }
  } catch {
    // ignore boost endpoint offline
  }

  const filteredSeeds =
    chainFilter === 'ALL'
      ? candidates
      : candidates.filter((c) => {
          const badge = getMultiChainMeta(c.chain).badge;
          if (chainFilter === 'BTC') {
            return c.address.toLowerCase() === '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599';
          }
          return badge === chainFilter || c.chain.toUpperCase() === chainFilter;
        });

  const targetSeeds = filteredSeeds.length > 0 ? filteredSeeds : candidates;

  const reports = await Promise.all(
    targetSeeds.map(async (item) => {
      try {
        return await analyzeTokenAddress(item.address, item.chain);
      } catch {
        return null;
      }
    })
  );

  return reports
    .filter((r): r is TokenSecurityReport => Boolean(r) && r!.safetyScore >= minScore)
    .sort((a, b) => b.safetyScore - a.safetyScore);
}

