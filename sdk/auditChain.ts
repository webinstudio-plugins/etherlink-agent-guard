import crypto from 'node:crypto';
import type { Address, Hex } from 'viem';

export const GENESIS_AUDIT_HASH: Hex =
  '0x0000000000000000000000000000000000000000000000000000000000000000';

export interface Ed25519AuditKeyPair {
  publicKeyPem: string;
  privateKeyPem: string;
  /** SHA-256 of DER SPKI public key, anchorable directly into AgentCapabilityRegistry */
  ed25519PubKeyHash: Hex;
}

export interface AuditReceiptPayload {
  seq: number;
  chainId: number;
  x402RequestId: Hex;
  agentAddress: Address;
  recipientAddress: Address;
  amountMicroUsdc: string;
  resourceHash: Hex;
  onChainReceiptHash: Hex;
  decision: 'ALLOW' | 'DENY';
  reasonCode: string;
  timestamp: number;
  prevEntryHash: Hex;
}

export interface SignedAuditReceiptEntry extends AuditReceiptPayload {
  entryHash: Hex;
  ed25519SignatureHex: string;
  ed25519PubKeyHash: Hex;
}

export interface AuditChainVerificationResult {
  valid: boolean;
  checkedCount: number;
  headHash: Hex;
  firstErrorIndex: number | null;
  reason: string | null;
}

export function generateAuditKeyPair(): Ed25519AuditKeyPair {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
  const ed25519PubKeyHash = `0x${crypto.createHash('sha256').update(spkiDer).digest('hex')}` as Hex;

  return { publicKeyPem, privateKeyPem, ed25519PubKeyHash };
}

export function computePublicKeyHash(publicKeyPem: string): Hex {
  const keyObj = crypto.createPublicKey(publicKeyPem);
  const spkiDer = keyObj.export({ type: 'spki', format: 'der' });
  return `0x${crypto.createHash('sha256').update(spkiDer).digest('hex')}` as Hex;
}

function canonicalizePayload(payload: AuditReceiptPayload): string {
  return JSON.stringify({
    seq: payload.seq,
    chainId: payload.chainId,
    x402RequestId: payload.x402RequestId.toLowerCase(),
    agentAddress: payload.agentAddress.toLowerCase(),
    recipientAddress: payload.recipientAddress.toLowerCase(),
    amountMicroUsdc: payload.amountMicroUsdc,
    resourceHash: payload.resourceHash.toLowerCase(),
    onChainReceiptHash: payload.onChainReceiptHash.toLowerCase(),
    decision: payload.decision,
    reasonCode: payload.reasonCode,
    timestamp: payload.timestamp,
    prevEntryHash: payload.prevEntryHash.toLowerCase(),
  });
}

function sha256Hex(text: string): Hex {
  return `0x${crypto.createHash('sha256').update(text, 'utf8').digest('hex')}` as Hex;
}

/**
 * Append-only Ed25519 + SHA-256 tamper-evident audit receipt chain.
 * Any 1-bit modification to amount, recipient, chainId, reasonCode, or ordering
 * breaks both the SHA-256 hash chain and the Ed25519 signature immediately.
 */
export class Ed25519AuditChain {
  public readonly keyPair: Ed25519AuditKeyPair;
  public readonly chainId: number;
  private readonly privateKeyObj: crypto.KeyObject;
  private readonly entries: SignedAuditReceiptEntry[] = [];

  constructor(chainId: number, keyPair: Ed25519AuditKeyPair = generateAuditKeyPair()) {
    this.chainId = chainId;
    this.keyPair = keyPair;
    this.privateKeyObj = crypto.createPrivateKey(keyPair.privateKeyPem);
  }

  public get length(): number {
    return this.entries.length;
  }

  public get headHash(): Hex {
    return this.entries.length === 0
      ? GENESIS_AUDIT_HASH
      : this.entries[this.entries.length - 1].entryHash;
  }

  public getEntries(): readonly SignedAuditReceiptEntry[] {
    return this.entries.map((e) => ({ ...e }));
  }

  public append(input: {
    x402RequestId: Hex;
    agentAddress: Address;
    recipientAddress: Address;
    amountMicroUsdc: bigint;
    resourceHash: Hex;
    onChainReceiptHash: Hex;
    decision: 'ALLOW' | 'DENY';
    reasonCode: string;
    timestamp: number;
  }): SignedAuditReceiptEntry {
    const payload: AuditReceiptPayload = {
      seq: this.entries.length,
      chainId: this.chainId,
      x402RequestId: input.x402RequestId,
      agentAddress: input.agentAddress,
      recipientAddress: input.recipientAddress,
      amountMicroUsdc: input.amountMicroUsdc.toString(),
      resourceHash: input.resourceHash,
      onChainReceiptHash: input.onChainReceiptHash,
      decision: input.decision,
      reasonCode: input.reasonCode,
      timestamp: input.timestamp,
      prevEntryHash: this.headHash,
    };

    const canonical = canonicalizePayload(payload);
    const entryHash = sha256Hex(canonical);
    const sigBuf = crypto.sign(null, Buffer.from(canonical, 'utf8'), this.privateKeyObj);

    const entry: SignedAuditReceiptEntry = {
      ...payload,
      entryHash,
      ed25519SignatureHex: sigBuf.toString('hex'),
      ed25519PubKeyHash: this.keyPair.ed25519PubKeyHash,
    };

    this.entries.push(entry);
    return { ...entry };
  }

  public verify(): AuditChainVerificationResult {
    return verifyAuditChain(this.entries, this.keyPair.publicKeyPem);
  }
}

export function verifyAuditChain(
  entries: readonly SignedAuditReceiptEntry[],
  expectedPublicKeyPem: string
): AuditChainVerificationResult {
  const pubKeyObj = crypto.createPublicKey(expectedPublicKeyPem);
  const expectedPubKeyHash = computePublicKeyHash(expectedPublicKeyPem);

  let prevHash: Hex = GENESIS_AUDIT_HASH;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];

    if (entry.seq !== i) {
      return {
        valid: false,
        checkedCount: i,
        headHash: prevHash,
        firstErrorIndex: i,
        reason: `Sequence mismatch at index ${i}: expected ${i}, got ${entry.seq}`,
      };
    }

    if (entry.prevEntryHash.toLowerCase() !== prevHash.toLowerCase()) {
      return {
        valid: false,
        checkedCount: i,
        headHash: prevHash,
        firstErrorIndex: i,
        reason: `Broken SHA-256 chain link at index ${i}`,
      };
    }

    if (entry.ed25519PubKeyHash.toLowerCase() !== expectedPubKeyHash.toLowerCase()) {
      return {
        valid: false,
        checkedCount: i,
        headHash: prevHash,
        firstErrorIndex: i,
        reason: `Ed25519 public key hash mismatch at index ${i}`,
      };
    }

    const canonical = canonicalizePayload({
      seq: entry.seq,
      chainId: entry.chainId,
      x402RequestId: entry.x402RequestId,
      agentAddress: entry.agentAddress,
      recipientAddress: entry.recipientAddress,
      amountMicroUsdc: entry.amountMicroUsdc,
      resourceHash: entry.resourceHash,
      onChainReceiptHash: entry.onChainReceiptHash,
      decision: entry.decision,
      reasonCode: entry.reasonCode,
      timestamp: entry.timestamp,
      prevEntryHash: entry.prevEntryHash,
    });

    const expectedEntryHash = sha256Hex(canonical);
    if (entry.entryHash.toLowerCase() !== expectedEntryHash.toLowerCase()) {
      return {
        valid: false,
        checkedCount: i,
        headHash: prevHash,
        firstErrorIndex: i,
        reason: `SHA-256 entryHash tamper detected at index ${i}`,
      };
    }

    let sigValid = false;
    try {
      sigValid = crypto.verify(
        null,
        Buffer.from(canonical, 'utf8'),
        pubKeyObj,
        Buffer.from(entry.ed25519SignatureHex, 'hex')
      );
    } catch {
      sigValid = false;
    }

    if (!sigValid) {
      return {
        valid: false,
        checkedCount: i,
        headHash: prevHash,
        firstErrorIndex: i,
        reason: `Invalid Ed25519 signature at index ${i}`,
      };
    }

    prevHash = entry.entryHash;
  }

  return {
    valid: true,
    checkedCount: entries.length,
    headHash: prevHash,
    firstErrorIndex: null,
    reason: null,
  };
}
