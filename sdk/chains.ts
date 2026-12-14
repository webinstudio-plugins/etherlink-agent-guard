import crypto from 'node:crypto';
import { defineChain, keccak256, stringToHex, type Chain, type Hex } from 'viem';

export type SupportedNetworkKey =
  | 'etherlink-mainnet'
  | 'etherlink-shadownet'
  | 'taiko-alethia'
  | 'taiko-hoodi'
  | 'avalanche-cchain'
  | 'avalanche-fuji';

export interface GuardNetworkConfig {
  key: SupportedNetworkKey;
  name: string;
  ecosystem: 'Tezos Etherlink' | 'Taiko' | 'Avalanche';
  isTestnet: boolean;
  chainId: number;
  chainIdHex: Hex;
  nativeSymbol: 'XTZ' | 'ETH' | 'AVAX';
  rpcUrl: string;
  fallbackRpcUrl?: string;
  explorerUrl: string;
  faucetUrl?: string;
  /** Canonical 6-decimal USDC address when deployed on network; null when testnet deploys MockUSDC */
  canonicalUsdcAddress: `0x${string}` | null;
  usdcDecimals: 6;
  confirmationModel: string;
  viemChain: Chain;
}

export const etherlinkMainnetChain: Chain = defineChain({
  id: 42793,
  name: 'Etherlink Mainnet',
  nativeCurrency: { name: 'Tez', symbol: 'XTZ', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://node.mainnet.etherlink.com'] },
  },
  blockExplorers: {
    default: { name: 'Etherlink Explorer', url: 'https://explorer.etherlink.com' },
  },
});

export const etherlinkShadownetChain: Chain = defineChain({
  id: 127823,
  name: 'Etherlink Shadownet Testnet',
  nativeCurrency: { name: 'Tez', symbol: 'XTZ', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://node.shadownet.etherlink.com'] },
  },
  blockExplorers: {
    default: { name: 'Etherlink Shadownet Explorer', url: 'https://shadownet.explorer.etherlink.com' },
  },
  testnet: true,
});

export const taikoAlethiaChain: Chain = defineChain({
  id: 167000,
  name: 'Taiko Alethia',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://rpc.mainnet.taiko.xyz'] },
  },
  blockExplorers: {
    default: { name: 'Taikoscan', url: 'https://taikoscan.io' },
  },
});

export const taikoHoodiChain: Chain = defineChain({
  id: 167013,
  name: 'Taiko Hoodi Testnet',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://rpc.hoodi.taiko.xyz'] },
  },
  blockExplorers: {
    default: { name: 'Hoodi Taikoscan', url: 'https://hoodi.taikoscan.io' },
  },
  testnet: true,
});

export const avalancheCChain: Chain = defineChain({
  id: 43114,
  name: 'Avalanche C-Chain',
  nativeCurrency: { name: 'Avalanche', symbol: 'AVAX', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://api.avax.network/ext/bc/C/rpc'] },
  },
  blockExplorers: {
    default: { name: 'Snowtrace', url: 'https://snowtrace.io' },
  },
});

export const avalancheFujiChain: Chain = defineChain({
  id: 43113,
  name: 'Avalanche Fuji Testnet',
  nativeCurrency: { name: 'Avalanche', symbol: 'AVAX', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://api.avax-test.network/ext/bc/C/rpc'] },
  },
  blockExplorers: {
    default: { name: 'Snowtrace Fuji', url: 'https://testnet.snowtrace.io' },
  },
  testnet: true,
});

export const GUARD_NETWORKS: Record<SupportedNetworkKey, GuardNetworkConfig> = {
  'etherlink-mainnet': {
    key: 'etherlink-mainnet',
    name: 'Etherlink Mainnet',
    ecosystem: 'Tezos Etherlink',
    isTestnet: false,
    chainId: 42793,
    chainIdHex: '0xa729',
    nativeSymbol: 'XTZ',
    rpcUrl: 'https://node.mainnet.etherlink.com',
    fallbackRpcUrl: 'https://rpc.ankr.com/etherlink_mainnet',
    explorerUrl: 'https://explorer.etherlink.com',
    canonicalUsdcAddress: '0x796Ea11Fa2dD751eD01b53C372fFDB4AAa8f00F9',
    usdcDecimals: 6,
    confirmationModel: 'Tezos Smart Rollup (~500ms soft confirmation)',
    viemChain: etherlinkMainnetChain,
  },
  'etherlink-shadownet': {
    key: 'etherlink-shadownet',
    name: 'Etherlink Shadownet Testnet',
    ecosystem: 'Tezos Etherlink',
    isTestnet: true,
    chainId: 127823,
    chainIdHex: '0x1f34f',
    nativeSymbol: 'XTZ',
    rpcUrl: 'https://node.shadownet.etherlink.com',
    fallbackRpcUrl: 'https://rpc.ankr.com/etherlink_shadownet_testnet',
    explorerUrl: 'https://shadownet.explorer.etherlink.com',
    faucetUrl: 'https://faucet.etherlink.com',
    canonicalUsdcAddress: null,
    usdcDecimals: 6,
    confirmationModel: 'Tezos Smart Rollup Testnet (~500ms soft confirmation)',
    viemChain: etherlinkShadownetChain,
  },
  'taiko-alethia': {
    key: 'taiko-alethia',
    name: 'Taiko Alethia Mainnet',
    ecosystem: 'Taiko',
    isTestnet: false,
    chainId: 167000,
    chainIdHex: '0x28c58',
    nativeSymbol: 'ETH',
    rpcUrl: 'https://rpc.mainnet.taiko.xyz',
    explorerUrl: 'https://taikoscan.io',
    canonicalUsdcAddress: '0x07d83526730c7438048D55A4fc0b850e2aaB6f0b',
    usdcDecimals: 6,
    confirmationModel: 'Type-1 Ethereum-Equivalent Based Rollup',
    viemChain: taikoAlethiaChain,
  },
  'taiko-hoodi': {
    key: 'taiko-hoodi',
    name: 'Taiko Hoodi Testnet',
    ecosystem: 'Taiko',
    isTestnet: true,
    chainId: 167013,
    chainIdHex: '0x28c65',
    nativeSymbol: 'ETH',
    rpcUrl: 'https://rpc.hoodi.taiko.xyz',
    explorerUrl: 'https://hoodi.taikoscan.io',
    faucetUrl: 'https://bridge.hoodi.taiko.xyz',
    canonicalUsdcAddress: null,
    usdcDecimals: 6,
    confirmationModel: 'Type-1 Based Rollup Testnet with Preconfirmations',
    viemChain: taikoHoodiChain,
  },
  'avalanche-cchain': {
    key: 'avalanche-cchain',
    name: 'Avalanche C-Chain Mainnet',
    ecosystem: 'Avalanche',
    isTestnet: false,
    chainId: 43114,
    chainIdHex: '0xa86a',
    nativeSymbol: 'AVAX',
    rpcUrl: 'https://api.avax.network/ext/bc/C/rpc',
    explorerUrl: 'https://snowtrace.io',
    canonicalUsdcAddress: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E',
    usdcDecimals: 6,
    confirmationModel: 'Snowman Sub-Second Finality EVM',
    viemChain: avalancheCChain,
  },
  'avalanche-fuji': {
    key: 'avalanche-fuji',
    name: 'Avalanche Fuji Testnet',
    ecosystem: 'Avalanche',
    isTestnet: true,
    chainId: 43113,
    chainIdHex: '0xa869',
    nativeSymbol: 'AVAX',
    rpcUrl: 'https://api.avax-test.network/ext/bc/C/rpc',
    explorerUrl: 'https://testnet.snowtrace.io',
    faucetUrl: 'https://faucet.avax.network/',
    canonicalUsdcAddress: '0x5425890298aed601595a70AB815c96711a31Bc65',
    usdcDecimals: 6,
    confirmationModel: 'Snowman Sub-Second Finality Testnet EVM',
    viemChain: avalancheFujiChain,
  },
};

export const MAINNET_CHAIN_IDS = {
  etherlink: 42793,
  taiko: 167000,
  avalanche: 43114,
} as const;

export function hashResource(resource: string): Hex {
  return keccak256(stringToHex(resource));
}

export function sha256Bytes32(payload: string | Uint8Array): Hex {
  const buf = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : Buffer.from(payload);
  return `0x${crypto.createHash('sha256').update(buf).digest('hex')}` as Hex;
}
