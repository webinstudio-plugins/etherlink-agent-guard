import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  decodeErrorResult,
  decodeEventLog,
  decodeFunctionResult,
  encodeDeployData,
  encodeFunctionData,
  getAddress,
  type Abi,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { Common, Hardfork, Mainnet, createCustomCommon } from '@ethereumjs/common';
import { createEVM, type EVM } from '@ethereumjs/evm';
import { SimpleStateManager } from '@ethereumjs/statemanager';
import {
  bytesToHex,
  createAddressFromString,
  createZeroAddress,
  hexToBytes,
} from '@ethereumjs/util';

type EvmBlock = NonNullable<Parameters<EVM['runCall']>[0]['block']>;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface CompiledContractArtifact {
  contractName: string;
  sourceName: string;
  compilerVersion: string;
  evmVersion: string;
  optimizer: { enabled: boolean; runs: number };
  abi: Abi;
  bytecode: Hex;
  deployedBytecode: Hex;
  bytecodeSizeBytes: number;
  deployedBytecodeSizeBytes: number;
  bytecodeSha256: string;
}

export interface SessionPolicyTypedData {
  operator: Address;
  agent: Address;
  token: Address;
  maxPerTx: bigint;
  maxPer24h: bigint;
  validAfter: bigint;
  validUntil: bigint;
  policyEpoch: bigint;
}

export const SESSION_POLICY_EIP712_TYPES = {
  SessionPolicy: [
    { name: 'operator', type: 'address' },
    { name: 'agent', type: 'address' },
    { name: 'token', type: 'address' },
    { name: 'maxPerTx', type: 'uint256' },
    { name: 'maxPer24h', type: 'uint256' },
    { name: 'validAfter', type: 'uint64' },
    { name: 'validUntil', type: 'uint64' },
    { name: 'policyEpoch', type: 'uint64' },
  ],
} as const;

export async function signSessionPolicy(params: {
  operatorPrivateKey: Hex;
  chainId: number;
  verifyingContract: Address;
  policy: SessionPolicyTypedData;
}): Promise<Hex> {
  const account = privateKeyToAccount(params.operatorPrivateKey);
  return account.signTypedData({
    domain: {
      name: 'EtherlinkAgentGuard',
      version: '1',
      chainId: params.chainId,
      verifyingContract: getAddress(params.verifyingContract),
    },
    types: SESSION_POLICY_EIP712_TYPES,
    primaryType: 'SessionPolicy',
    message: {
      operator: getAddress(params.policy.operator),
      agent: getAddress(params.policy.agent),
      token: getAddress(params.policy.token),
      maxPerTx: params.policy.maxPerTx,
      maxPer24h: params.policy.maxPer24h,
      validAfter: params.policy.validAfter,
      validUntil: params.policy.validUntil,
      policyEpoch: params.policy.policyEpoch,
    },
  });
}

function resolveArtifactsDir(): string {
  const candidates = [
    path.resolve(__dirname, '../artifacts'),
    path.resolve(__dirname, '../../artifacts'),
    path.resolve(process.cwd(), 'artifacts'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'manifest.json'))) {
      return dir;
    }
  }
  return candidates[0];
}

export function loadCompiledArtifact(contractName: string): CompiledContractArtifact {
  const artifactsDir = resolveArtifactsDir();
  const artifactPath = path.join(artifactsDir, `${contractName}.json`);
  if (!fs.existsSync(artifactPath)) {
    throw new Error(`Compiled artifact not found: ${artifactPath}. Run "npm run compile" first.`);
  }
  return JSON.parse(fs.readFileSync(artifactPath, 'utf8')) as CompiledContractArtifact;
}

export class EvmRevertError extends Error {
  public readonly errorName: string;
  public readonly errorArgs: readonly unknown[];
  public readonly rawReturnData: Hex;
  public readonly gasUsed: bigint;

  constructor(
    errorName: string,
    errorArgs: readonly unknown[],
    rawReturnData: Hex,
    gasUsed: bigint
  ) {
    super(`EVM reverted with ${errorName}(${errorArgs.map(String).join(', ')})`);
    this.name = 'EvmRevertError';
    this.errorName = errorName;
    this.errorArgs = errorArgs;
    this.rawReturnData = rawReturnData;
    this.gasUsed = gasUsed;
  }
}

export interface DecodedEventLog {
  address: Address;
  eventName: string;
  args: Record<string, unknown>;
}

export interface EvmCallOutcome<T = unknown> {
  returnData: Hex;
  decoded: T;
  gasUsed: bigint;
  logs: DecodedEventLog[];
}

export class DeployedEvmContract {
  public readonly name: string;
  public readonly address: Address;
  public readonly abi: Abi;
  private readonly runtime: LocalMultiChainEvm;

  constructor(runtime: LocalMultiChainEvm, name: string, address: Address, abi: Abi) {
    this.runtime = runtime;
    this.name = name;
    this.address = getAddress(address);
    this.abi = abi;
  }

  public async send<T = unknown>(
    caller: Address,
    functionName: string,
    args: readonly unknown[] = []
  ): Promise<EvmCallOutcome<T>> {
    return this.runtime.callContract<T>(this, caller, functionName, args, false);
  }

  public async read<T = unknown>(
    functionName: string,
    args: readonly unknown[] = [],
    caller: Address = '0x0000000000000000000000000000000000000001'
  ): Promise<T> {
    const out = await this.runtime.callContract<T>(this, caller, functionName, args, true);
    return out.decoded;
  }
}

/**
 * Real in-process EthereumJS v10 EVM + viem ABI/EIP-712 harness configurable for:
 *   - Etherlink Mainnet (`chainId: 42793`) & Shadownet (`127823`)
 *   - Taiko Alethia (`chainId: 167000`) & Hoodi (`167013`)
 *   - Avalanche C-Chain (`chainId: 43114`) & Fuji (`43113`)
 *
 * Executes actual `solc 0.8.24` compiled bytecode with authentic storage slots,
 * `block.chainid`, `ecrecover` precompile, `sha256` precompile, gas metering,
 * event decoding, and custom error decoding.
 */
export class LocalMultiChainEvm {
  public readonly evm: EVM;
  public readonly common: Common;
  public readonly chainId: number;
  private currentTimestamp: bigint;
  private currentBlockNumber: bigint;
  private readonly abisByAddress = new Map<string, Abi>();

  private constructor(evm: EVM, common: Common, chainId: number, initialTimestamp: bigint) {
    this.evm = evm;
    this.common = common;
    this.chainId = chainId;
    this.currentTimestamp = initialTimestamp;
    this.currentBlockNumber = 20_000_000n;
  }

  public static async create(
    chainId: number = 42793, // Default: Etherlink Mainnet
    initialTimestamp: bigint = 1_797_256_800n // 2026-12-14T14:00:00Z
  ): Promise<LocalMultiChainEvm> {
    const common = createCustomCommon({ chainId }, Mainnet, {
      hardfork: Hardfork.Shanghai,
    });
    const stateManager = new SimpleStateManager();
    const evm = await createEVM({ common, stateManager });
    return new LocalMultiChainEvm(evm, common, chainId, initialTimestamp);
  }

  public get timestamp(): bigint {
    return this.currentTimestamp;
  }

  public get blockNumber(): bigint {
    return this.currentBlockNumber;
  }

  public advanceTime(deltaSeconds: bigint | number): void {
    this.currentTimestamp += BigInt(deltaSeconds);
    this.currentBlockNumber += 1n;
  }

  public setTimestamp(ts: bigint | number): void {
    this.currentTimestamp = BigInt(ts);
    this.currentBlockNumber += 1n;
  }

  private buildBlock(): EvmBlock {
    return {
      header: {
        number: this.currentBlockNumber,
        coinbase: createZeroAddress(),
        timestamp: this.currentTimestamp,
        difficulty: 0n,
        prevRandao: new Uint8Array(32),
        gasLimit: 30_000_000n,
        baseFeePerGas: 1_000_000_000n,
        getBlobGasPrice: () => 1n,
      },
    };
  }

  public async deploy(
    contractName: string,
    deployer: Address,
    constructorArgs: readonly unknown[] = []
  ): Promise<{ contract: DeployedEvmContract; gasUsed: bigint }> {
    const artifact = loadCompiledArtifact(contractName);
    const deployHex = encodeDeployData({
      abi: artifact.abi,
      bytecode: artifact.bytecode,
      args: constructorArgs,
    });

    const callerAddr = createAddressFromString(getAddress(deployer));
    this.currentBlockNumber += 1n;

    const result = await this.evm.runCall({
      caller: callerAddr,
      origin: callerAddr,
      data: hexToBytes(deployHex),
      gasLimit: 12_000_000n,
      block: this.buildBlock(),
    });

    if (result.execResult.exceptionError || !result.createdAddress) {
      throw this.decodeRevert(
        artifact.abi,
        result.execResult.returnValue,
        result.execResult.executionGasUsed,
        result.execResult.exceptionError?.error ?? 'DEPLOY_FAILED'
      );
    }

    const deployedAddress = getAddress(result.createdAddress.toString());
    this.abisByAddress.set(deployedAddress.toLowerCase(), artifact.abi);
    const contract = new DeployedEvmContract(this, contractName, deployedAddress, artifact.abi);
    return { contract, gasUsed: result.execResult.executionGasUsed };
  }

  public async callContract<T = unknown>(
    contract: DeployedEvmContract,
    caller: Address,
    functionName: string,
    args: readonly unknown[],
    isStatic: boolean
  ): Promise<EvmCallOutcome<T>> {
    const calldata = encodeFunctionData({
      abi: contract.abi,
      functionName,
      args,
    });
    const callerAddr = createAddressFromString(getAddress(caller));
    const toAddr = createAddressFromString(contract.address);

    if (!isStatic) {
      this.currentBlockNumber += 1n;
    }

    const result = await this.evm.runCall({
      to: toAddr,
      caller: callerAddr,
      origin: callerAddr,
      data: hexToBytes(calldata),
      gasLimit: 8_000_000n,
      isStatic,
      block: this.buildBlock(),
    });

    if (result.execResult.exceptionError) {
      throw this.decodeRevert(
        contract.abi,
        result.execResult.returnValue,
        result.execResult.executionGasUsed,
        result.execResult.exceptionError.error
      );
    }

    const returnHex = bytesToHex(result.execResult.returnValue) as Hex;
    let decoded: unknown = undefined;
    if (returnHex !== '0x') {
      decoded = decodeFunctionResult({
        abi: contract.abi,
        functionName,
        data: returnHex,
      });
    }

    const decodedLogs: DecodedEventLog[] = [];
    for (const rawLog of result.execResult.logs ?? []) {
      const [addrBytes, topicBytes, dataBytes] = rawLog;
      const emitter = getAddress(bytesToHex(addrBytes));
      const logAbi = this.abisByAddress.get(emitter.toLowerCase()) ?? contract.abi;
      const topics = topicBytes.map((t) => bytesToHex(t) as Hex);
      const data = bytesToHex(dataBytes) as Hex;
      if (topics.length === 0) continue;
      try {
        const parsed = decodeEventLog({
          abi: logAbi,
          data,
          topics: topics as [Hex, ...Hex[]],
          strict: false,
        });
        decodedLogs.push({
          address: emitter,
          eventName: parsed.eventName ?? 'UnknownEvent',
          args: (parsed.args ?? {}) as Record<string, unknown>,
        });
      } catch {
        // Ignore unrecognized logs from auxiliary contracts
      }
    }

    return {
      returnData: returnHex,
      decoded: decoded as T,
      gasUsed: result.execResult.executionGasUsed,
      logs: decodedLogs,
    };
  }

  private decodeRevert(
    primaryAbi: Abi,
    returnValue: Uint8Array,
    gasUsed: bigint,
    fallbackName: string
  ): EvmRevertError {
    const rawHex = bytesToHex(returnValue) as Hex;
    if (returnValue.length >= 4) {
      const candidates: Abi[] = [primaryAbi, ...this.abisByAddress.values()];
      for (const abi of candidates) {
        try {
          const decoded = decodeErrorResult({ abi, data: rawHex });
          if (decoded) {
            return new EvmRevertError(
              decoded.errorName,
              decoded.args ?? [],
              rawHex,
              gasUsed
            );
          }
        } catch {
          // Try next ABI
        }
      }
    }
    return new EvmRevertError(fallbackName, [], rawHex, gasUsed);
  }
}
