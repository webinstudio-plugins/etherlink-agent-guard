import crypto from 'node:crypto';
import { getAddress, type Address, type Hex } from 'viem';
import { GUARD_NETWORKS, hashResource, type SupportedNetworkKey } from './chains.js';
import { scanPromptFirewall, type PromptFirewallReport } from './promptFirewall.js';
import {
  GENESIS_AUDIT_HASH,
  type Ed25519AuditChain,
  type SignedAuditReceiptEntry,
} from './auditChain.js';

export interface X402HttpRequest {
  method: string;
  path: string;
  headers: Record<string, string | undefined>;
  body?: unknown;
}

export interface X402HttpResponse {
  status: 200 | 402 | 403;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export interface X402UsdcPaymentChallenge {
  x402Version: 1;
  scheme: 'evm-eip712-session-guard-usdc';
  network: SupportedNetworkKey;
  chainId: number;
  asset: Address;
  assetSymbol: 'USDC';
  assetDecimals: 6;
  payTo: Address;
  maxAmountRequiredMicroUsdc: string;
  resourcePath: string;
  resourceHash: Hex;
  x402RequestId: Hex;
  sessionGuardAddress: Address;
  capabilityRegistryAddress: Address;
  expiresAtUnix: number;
}

export interface X402PaymentHeaderPayload {
  x402Version: 1;
  chainId: number;
  x402RequestId: Hex;
  agentAddress: Address;
  recipientAddress: Address;
  amountMicroUsdc: string;
  sessionNonce: string;
  resourceHash: Hex;
  onChainReceiptHash: Hex;
  txHash?: Hex;
}

export interface AgentCapabilityCheckResult {
  active: boolean;
  operator?: Address;
  reason?: string;
}

export interface OnChainSettlementCheckResult {
  settled: boolean;
  onChainReceiptHash?: Hex;
  reason?: string;
}

export interface X402GuardMiddlewareConfig {
  network: SupportedNetworkKey;
  payTo: Address;
  priceMicroUsdc: bigint;
  tokenAddress?: Address;
  sessionGuardAddress: Address;
  capabilityRegistryAddress: Address;
  allowedExtraAddresses?: string[];
  challengeTtlSeconds?: number;
  auditChain?: Ed25519AuditChain;
  verifyAgentCapability: (agentAddress: Address) => Promise<AgentCapabilityCheckResult>;
  verifySettlement: (payment: X402PaymentHeaderPayload) => Promise<OnChainSettlementCheckResult>;
  onAuthorized: (
    req: X402HttpRequest,
    context: {
      payment: X402PaymentHeaderPayload;
      capability: AgentCapabilityCheckResult;
      auditEntry?: SignedAuditReceiptEntry;
    }
  ) => Promise<Record<string, unknown>> | Record<string, unknown>;
}

const ZERO_ADDRESS: Address = '0x0000000000000000000000000000000000000000';

function getHeaderCaseInsensitive(
  headers: Record<string, string | undefined>,
  targetName: string
): string | undefined {
  const lower = targetName.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower && v !== undefined) {
      return v;
    }
  }
  return undefined;
}

function serializeUntrustedSurface(req: X402HttpRequest): string {
  const parts: string[] = [req.path];
  for (const [key, val] of Object.entries(req.headers)) {
    const lk = key.toLowerCase();
    if (lk === 'x-payment' || lk === 'payment-signature' || lk === 'authorization') {
      continue;
    }
    if (val) parts.push(`${key}: ${val}`);
  }
  if (req.body !== undefined) {
    parts.push(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
  }
  return parts.join('\n');
}

function decodePaymentHeader(rawHeader: string): X402PaymentHeaderPayload {
  const trimmed = rawHeader.trim();
  const jsonText = trimmed.startsWith('{')
    ? trimmed
    : Buffer.from(trimmed, 'base64').toString('utf8');
  const parsed = JSON.parse(jsonText) as Partial<X402PaymentHeaderPayload>;
  if (
    parsed.x402Version !== 1 ||
    typeof parsed.chainId !== 'number' ||
    !parsed.x402RequestId ||
    !parsed.agentAddress ||
    !parsed.recipientAddress ||
    !parsed.amountMicroUsdc ||
    !parsed.sessionNonce ||
    !parsed.resourceHash ||
    !parsed.onChainReceiptHash
  ) {
    throw new Error('Malformed x402 payment header payload');
  }
  return {
    x402Version: 1,
    chainId: parsed.chainId,
    x402RequestId: parsed.x402RequestId,
    agentAddress: getAddress(parsed.agentAddress),
    recipientAddress: getAddress(parsed.recipientAddress),
    amountMicroUsdc: parsed.amountMicroUsdc,
    sessionNonce: parsed.sessionNonce,
    resourceHash: parsed.resourceHash,
    onChainReceiptHash: parsed.onChainReceiptHash,
    txHash: parsed.txHash,
  };
}

export function encodeX402PaymentHeader(payload: X402PaymentHeaderPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
}

/**
 * Multi-Chain x402 HTTP 402 -> 200 / 403 Guard Middleware for Etherlink (42793),
 * Taiko Alethia (167000), and Avalanche C-Chain (43114).
 */
export class X402GuardMiddleware {
  private readonly config: X402GuardMiddlewareConfig;
  private readonly consumedRequestIds = new Set<string>();
  private readonly consumedReceiptHashes = new Set<string>();

  constructor(config: X402GuardMiddlewareConfig) {
    this.config = config;
  }

  public async handle(req: X402HttpRequest): Promise<X402HttpResponse> {
    const net = GUARD_NETWORKS[this.config.network];
    const assetAddress =
      this.config.tokenAddress ?? net.canonicalUsdcAddress ?? ZERO_ADDRESS;
    const nowSec = Math.floor(Date.now() / 1000);
    const resourceHash = hashResource(`${req.method.toUpperCase()} ${req.path}`);

    // Gate 1: Pre-payment Prompt-Injection, Homoglyph, URL/Base64 & Redirect Firewall
    const untrustedSurface = serializeUntrustedSurface(req);
    const fwReport: PromptFirewallReport = scanPromptFirewall(untrustedSurface, {
      expectedRecipient: this.config.payTo,
      allowedAddresses: [
        this.config.sessionGuardAddress,
        this.config.capabilityRegistryAddress,
        assetAddress,
        ...(this.config.allowedExtraAddresses ?? []),
      ],
      strictZeroWidthBlock: true,
    });

    if (fwReport.decision === 'BLOCK') {
      const primaryRule = fwReport.findings[0]?.ruleId ?? 'PROMPT_FIREWALL_BLOCKED';
      const denyReqId = `0x${crypto.randomBytes(32).toString('hex')}` as Hex;
      const auditEntry = this.recordAudit({
        x402RequestId: denyReqId,
        agentAddress: ZERO_ADDRESS,
        recipientAddress: this.config.payTo,
        amountMicroUsdc: 0n,
        resourceHash,
        onChainReceiptHash: GENESIS_AUDIT_HASH,
        decision: 'DENY',
        reasonCode: primaryRule,
        timestamp: nowSec,
      });

      return {
        status: 403,
        headers: {
          'content-type': 'application/json',
          'x-etherlink-agent-guard': 'BLOCK',
          ...(auditEntry ? { 'x-audit-receipt-hash': auditEntry.entryHash } : {}),
        },
        body: {
          error: 'PROMPT_FIREWALL_BLOCKED',
          ruleId: primaryRule,
          riskScore: fwReport.riskScore,
          findings: fwReport.findings,
          auditReceiptHash: auditEntry?.entryHash ?? null,
        },
      };
    }

    // Gate 2: Issue HTTP 402 Payment Required challenge when header is absent
    const rawHeader =
      getHeaderCaseInsensitive(req.headers, 'x-payment') ??
      getHeaderCaseInsensitive(req.headers, 'payment-signature');

    if (!rawHeader) {
      const x402RequestId = `0x${crypto.randomBytes(32).toString('hex')}` as Hex;
      const challenge: X402UsdcPaymentChallenge = {
        x402Version: 1,
        scheme: 'evm-eip712-session-guard-usdc',
        network: net.key,
        chainId: net.chainId,
        asset: getAddress(assetAddress),
        assetSymbol: 'USDC',
        assetDecimals: 6,
        payTo: getAddress(this.config.payTo),
        maxAmountRequiredMicroUsdc: this.config.priceMicroUsdc.toString(),
        resourcePath: req.path,
        resourceHash,
        x402RequestId,
        sessionGuardAddress: getAddress(this.config.sessionGuardAddress),
        capabilityRegistryAddress: getAddress(this.config.capabilityRegistryAddress),
        expiresAtUnix: nowSec + (this.config.challengeTtlSeconds ?? 300),
      };

      const encodedChallenge = Buffer.from(JSON.stringify(challenge), 'utf8').toString('base64');
      return {
        status: 402,
        headers: {
          'content-type': 'application/json',
          'x-payment-required': encodedChallenge,
        },
        body: {
          error: 'PAYMENT_REQUIRED',
          accepts: [challenge],
        },
      };
    }

    let payment: X402PaymentHeaderPayload;
    try {
      payment = decodePaymentHeader(rawHeader);
    } catch (err) {
      return {
        status: 403,
        headers: { 'content-type': 'application/json', 'x-etherlink-agent-guard': 'DENY' },
        body: {
          error: 'MALFORMED_PAYMENT_HEADER',
          message: err instanceof Error ? err.message : 'Invalid payment header',
        },
      };
    }

    // Gate 3: Validate chainId, recipient, amount, resourceHash & replay guard
    if (payment.chainId !== net.chainId) {
      return this.denyWithAudit(payment, resourceHash, 'CHAIN_ID_MISMATCH', nowSec);
    }
    if (payment.recipientAddress.toLowerCase() !== this.config.payTo.toLowerCase()) {
      return this.denyWithAudit(payment, resourceHash, 'RECIPIENT_MISMATCH', nowSec);
    }
    const paidMicroUsdc = BigInt(payment.amountMicroUsdc);
    if (paidMicroUsdc < this.config.priceMicroUsdc) {
      return this.denyWithAudit(payment, resourceHash, 'INSUFFICIENT_PAYMENT_AMOUNT', nowSec);
    }
    if (payment.resourceHash.toLowerCase() !== resourceHash.toLowerCase()) {
      return this.denyWithAudit(payment, resourceHash, 'RESOURCE_HASH_MISMATCH', nowSec);
    }
    const reqKey = payment.x402RequestId.toLowerCase();
    const rcptKey = payment.onChainReceiptHash.toLowerCase();
    if (this.consumedRequestIds.has(reqKey) || this.consumedReceiptHashes.has(rcptKey)) {
      return this.denyWithAudit(payment, resourceHash, 'REPLAY_PAYMENT_DETECTED', nowSec);
    }

    // Gate 4: Live AgentCapabilityRegistry check
    const capability = await this.config.verifyAgentCapability(payment.agentAddress);
    if (!capability.active) {
      return this.denyWithAudit(
        payment,
        resourceHash,
        capability.reason ?? 'AGENT_CAPABILITY_INACTIVE',
        nowSec
      );
    }

    // Gate 5: Live on-chain AgentSessionGuard settlement verification
    const settlement = await this.config.verifySettlement(payment);
    if (!settlement.settled) {
      return this.denyWithAudit(
        payment,
        resourceHash,
        settlement.reason ?? 'ONCHAIN_SETTLEMENT_UNVERIFIED',
        nowSec
      );
    }

    // Commit replay keys BEFORE executing downstream handler
    this.consumedRequestIds.add(reqKey);
    this.consumedReceiptHashes.add(rcptKey);

    const auditEntry = this.recordAudit({
      x402RequestId: payment.x402RequestId,
      agentAddress: payment.agentAddress,
      recipientAddress: payment.recipientAddress,
      amountMicroUsdc: paidMicroUsdc,
      resourceHash,
      onChainReceiptHash: settlement.onChainReceiptHash ?? payment.onChainReceiptHash,
      decision: 'ALLOW',
      reasonCode: 'SETTLED_USDC_OK',
      timestamp: nowSec,
    });

    const data = await this.config.onAuthorized(req, {
      payment,
      capability,
      auditEntry,
    });

    const paymentResponseHeader = Buffer.from(
      JSON.stringify({
        settled: true,
        network: net.key,
        chainId: net.chainId,
        amountMicroUsdc: payment.amountMicroUsdc,
        onChainReceiptHash: settlement.onChainReceiptHash ?? payment.onChainReceiptHash,
        auditReceiptHash: auditEntry?.entryHash ?? null,
      }),
      'utf8'
    ).toString('base64');

    return {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'x-payment-response': paymentResponseHeader,
        'x-etherlink-agent-guard': 'ALLOW',
        ...(auditEntry ? { 'x-audit-receipt-hash': auditEntry.entryHash } : {}),
      },
      body: {
        ok: true,
        data,
        auditReceiptHash: auditEntry?.entryHash ?? null,
      },
    };
  }

  private denyWithAudit(
    payment: X402PaymentHeaderPayload,
    resourceHash: Hex,
    reasonCode: string,
    timestamp: number
  ): X402HttpResponse {
    const auditEntry = this.recordAudit({
      x402RequestId: payment.x402RequestId,
      agentAddress: payment.agentAddress,
      recipientAddress: payment.recipientAddress,
      amountMicroUsdc: BigInt(payment.amountMicroUsdc),
      resourceHash,
      onChainReceiptHash: payment.onChainReceiptHash,
      decision: 'DENY',
      reasonCode,
      timestamp,
    });

    return {
      status: 403,
      headers: {
        'content-type': 'application/json',
        'x-etherlink-agent-guard': 'DENY',
        ...(auditEntry ? { 'x-audit-receipt-hash': auditEntry.entryHash } : {}),
      },
      body: {
        error: reasonCode,
        auditReceiptHash: auditEntry?.entryHash ?? null,
      },
    };
  }

  private recordAudit(input: {
    x402RequestId: Hex;
    agentAddress: Address;
    recipientAddress: Address;
    amountMicroUsdc: bigint;
    resourceHash: Hex;
    onChainReceiptHash: Hex;
    decision: 'ALLOW' | 'DENY';
    reasonCode: string;
    timestamp: number;
  }): SignedAuditReceiptEntry | undefined {
    if (!this.config.auditChain) return undefined;
    return this.config.auditChain.append(input);
  }
}

export function createExpressX402GuardAdapter(middleware: X402GuardMiddleware) {
  return async (
    req: {
      method?: string;
      path?: string;
      url?: string;
      headers: Record<string, string | string[] | undefined>;
      body?: unknown;
    },
    res: {
      status: (code: number) => typeof res;
      setHeader: (name: string, value: string) => void;
      json: (payload: unknown) => void;
    }
  ): Promise<void> => {
    const flatHeaders: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(req.headers)) {
      flatHeaders[k] = Array.isArray(v) ? v.join(', ') : v;
    }
    const result = await middleware.handle({
      method: req.method ?? 'POST',
      path: req.path ?? req.url ?? '/',
      headers: flatHeaders,
      body: req.body,
    });
    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }
    res.status(result.status).json(result.body);
  };
}
