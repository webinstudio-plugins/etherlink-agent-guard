import fs from 'node:fs';
import path from 'node:path';
import {
  createPublicClient,
  createWalletClient,
  http,
  getAddress,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { GUARD_NETWORKS, type SupportedNetworkKey } from '../sdk/chains.js';
import { loadCompiledArtifact } from '../sdk/localEvm.js';

function parseArgs(): { network: SupportedNetworkKey; broadcast: boolean } {
  const args = process.argv.slice(2);
  const netIdx = args.indexOf('--network');
  const rawNet = (netIdx >= 0 ? args[netIdx + 1] : 'etherlink-shadownet') as SupportedNetworkKey;
  if (!(rawNet in GUARD_NETWORKS)) {
    throw new Error(
      `Unsupported network "${rawNet}". Valid values: ${Object.keys(GUARD_NETWORKS).join(', ')}`
    );
  }
  const broadcast = args.includes('--broadcast');
  return { network: rawNet, broadcast };
}

async function main(): Promise<void> {
  const { network, broadcast } = parseArgs();
  const cfg = GUARD_NETWORKS[network];

  const registryArt = loadCompiledArtifact('AgentCapabilityRegistry');
  const guardArt = loadCompiledArtifact('AgentSessionGuard');
  const escrowArt = loadCompiledArtifact('DeliverableHashEscrow');
  const mockUsdcArt = loadCompiledArtifact('MockUSDC');

  const plan = {
    mode: broadcast ? 'LIVE_BROADCAST' : 'DRY_RUN_ONLY',
    network: cfg.key,
    name: cfg.name,
    ecosystem: cfg.ecosystem,
    chainId: cfg.chainId,
    chainIdHex: cfg.chainIdHex,
    rpcUrl: cfg.rpcUrl,
    explorerUrl: cfg.explorerUrl,
    canonicalUsdcAddress: cfg.canonicalUsdcAddress,
    willDeployMockUsdc: cfg.isTestnet && cfg.canonicalUsdcAddress === null,
    contracts: [
      {
        name: 'AgentCapabilityRegistry',
        runtimeBytes: registryArt.deployedBytecodeSizeBytes,
        sha256: registryArt.bytecodeSha256,
      },
      {
        name: 'AgentSessionGuard',
        runtimeBytes: guardArt.deployedBytecodeSizeBytes,
        sha256: guardArt.bytecodeSha256,
      },
      {
        name: 'DeliverableHashEscrow',
        runtimeBytes: escrowArt.deployedBytecodeSizeBytes,
        sha256: escrowArt.bytecodeSha256,
      },
    ],
  };

  if (!broadcast) {
    console.log(JSON.stringify(plan, null, 2));
    console.log(
      '\n[DRY-RUN COMPLETE] Zero transactions broadcast. Pass --broadcast with DEPLOYER_PRIVATE_KEY to deploy live.'
    );
    return;
  }

  const pk = process.env.DEPLOYER_PRIVATE_KEY as Hex | undefined;
  if (!pk || pk === '0x0000000000000000000000000000000000000000000000000000000000000000') {
    throw new Error('Set DEPLOYER_PRIVATE_KEY in environment before running with --broadcast');
  }

  const account = privateKeyToAccount(pk);
  const feeRecipient = getAddress(
    (process.env.ESCROW_FEE_RECIPIENT as Address | undefined) || account.address
  );

  const publicClient = createPublicClient({
    chain: cfg.viemChain,
    transport: http(cfg.rpcUrl),
  });
  const walletClient = createWalletClient({
    account,
    chain: cfg.viemChain,
    transport: http(cfg.rpcUrl),
  });

  const regHash = await walletClient.deployContract({
    abi: registryArt.abi,
    bytecode: registryArt.bytecode,
  });
  const regReceipt = await publicClient.waitForTransactionReceipt({ hash: regHash });
  if (!regReceipt.contractAddress) throw new Error('Registry deploy failed');

  const guardHash = await walletClient.deployContract({
    abi: guardArt.abi,
    bytecode: guardArt.bytecode,
    args: [regReceipt.contractAddress],
  });
  const guardReceipt = await publicClient.waitForTransactionReceipt({ hash: guardHash });
  if (!guardReceipt.contractAddress) throw new Error('Guard deploy failed');

  const escrowHash = await walletClient.deployContract({
    abi: escrowArt.abi,
    bytecode: escrowArt.bytecode,
    args: [regReceipt.contractAddress, feeRecipient],
  });
  const escrowReceipt = await publicClient.waitForTransactionReceipt({ hash: escrowHash });
  if (!escrowReceipt.contractAddress) throw new Error('Escrow deploy failed');

  let mockUsdcAddress: Address | null = null;
  if (cfg.isTestnet && cfg.canonicalUsdcAddress === null) {
    const usdcHash = await walletClient.deployContract({
      abi: mockUsdcArt.abi,
      bytecode: mockUsdcArt.bytecode,
    });
    const usdcReceipt = await publicClient.waitForTransactionReceipt({ hash: usdcHash });
    mockUsdcAddress = usdcReceipt.contractAddress ?? null;
  }

  const record = {
    deployedAt: new Date().toISOString(),
    network: cfg.key,
    chainId: cfg.chainId,
    deployer: account.address,
    feeRecipient,
    addresses: {
      AgentCapabilityRegistry: regReceipt.contractAddress,
      AgentSessionGuard: guardReceipt.contractAddress,
      DeliverableHashEscrow: escrowReceipt.contractAddress,
      USDC: cfg.canonicalUsdcAddress ?? mockUsdcAddress,
    },
    txHashes: {
      AgentCapabilityRegistry: regHash,
      AgentSessionGuard: guardHash,
      DeliverableHashEscrow: escrowHash,
    },
  };

  const outDir = path.resolve(process.cwd(), 'deployments');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${cfg.key}.json`), JSON.stringify(record, null, 2), 'utf8');
  console.log(JSON.stringify(record, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
