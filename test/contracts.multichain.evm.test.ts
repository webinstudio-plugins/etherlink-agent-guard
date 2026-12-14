import { describe, it, expect } from 'vitest';
import {
  encodeFunctionData,
  keccak256,
  stringToHex,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  EvmRevertError,
  LocalMultiChainEvm,
  loadCompiledArtifact,
  signSessionPolicy,
  type SessionPolicyTypedData,
} from '../sdk/localEvm.js';
import { hashResource, sha256Bytes32 } from '../sdk/chains.js';

const OPERATOR_PK: Hex =
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const OTHER_PK: Hex =
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';

const OPERATOR: Address = privateKeyToAccount(OPERATOR_PK).address;
const AGENT: Address = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const MERCHANT: Address = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const UNAPPROVED: Address = '0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc';
const ARBITER: Address = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const FEE_RECIPIENT: Address = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';
const ERC20_TRANSFER_SELECTOR: Hex = '0xa9059cbb';

async function expectRevert(promise: Promise<unknown>, expectedErrorName: string): Promise<EvmRevertError> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(EvmRevertError);
    const rev = err as EvmRevertError;
    expect(rev.errorName).toBe(expectedErrorName);
    return rev;
  }
  throw new Error(`Expected EVM revert "${expectedErrorName}", but call succeeded`);
}

describe('Real solc 0.8.24 + Multi-Chain @ethereumjs/evm Contract Verification', () => {
  it('1. validates real solc 0.8.24 compiled artifacts under EIP-170 24,576-byte limit', () => {
    for (const name of [
      'AgentCapabilityRegistry',
      'AgentSessionGuard',
      'DeliverableHashEscrow',
      'MockUSDC',
      'MaliciousReentrantTarget',
    ]) {
      const art = loadCompiledArtifact(name);
      expect(art.compilerVersion).toContain('0.8.24');
      expect(art.evmVersion).toBe('shanghai');
      expect(art.deployedBytecodeSizeBytes).toBeGreaterThan(100);
      expect(art.deployedBytecodeSizeBytes).toBeLessThanOrEqual(24576);
      expect(art.abi.length).toBeGreaterThan(0);
    }
  });

  it('2. enforces ERC-8004 AgentCapabilityRegistry lifecycle & monotonic audit-root anchoring', async () => {
    const evm = await LocalMultiChainEvm.create(42793);
    const { contract: registry } = await evm.deploy('AgentCapabilityRegistry', OPERATOR);

    const capHash = keccak256(stringToHex('erc8004:etherlink-agent-v1'));
    const pubKeyHash = sha256Bytes32('ed25519-pub-key-v1');

    await registry.send(OPERATOR, 'registerAgent', [
      AGENT,
      'ipfs://webinstudio/erc8004-v1.json',
      capHash,
      pubKeyHash,
    ]);
    expect(await registry.read<boolean>('isAgentActive', [AGENT])).toBe(true);
    expect(await registry.read<Address>('operatorOf', [AGENT])).toBe(OPERATOR);

    // Anchor audit root at entryCount = 5
    const root1 = sha256Bytes32('chain-head-5');
    await registry.send(AGENT, 'anchorAuditRoot', [AGENT, root1, 5n]);
    const latest = await registry.read<[Hex, Hex, bigint, bigint]>('latestAuditRoot', [AGENT]);
    expect(latest[0]).toBe(root1);
    expect(latest[1]).toBe(pubKeyHash);
    expect(latest[2]).toBe(5n);

    // Reject non-monotonic rollback attempt (entryCount <= 5)
    await expectRevert(
      registry.send(AGENT, 'anchorAuditRoot', [AGENT, sha256Bytes32('rollback'), 5n]),
      'AuditCountNotMonotonic'
    );

    // Pause -> inactive, then unpause -> active
    await registry.send(OPERATOR, 'setAgentActive', [AGENT, false]);
    expect(await registry.read<boolean>('isAgentActive', [AGENT])).toBe(false);
    await registry.send(OPERATOR, 'setAgentActive', [AGENT, true]);
    expect(await registry.read<boolean>('isAgentActive', [AGENT])).toBe(true);

    // Irreversible revocation
    await registry.send(OPERATOR, 'revokeAgent', [AGENT]);
    expect(await registry.read<boolean>('isAgentActive', [AGENT])).toBe(false);
    await expectRevert(
      registry.send(OPERATOR, 'setAgentActive', [AGENT, true]),
      'AgentAlreadyRevoked'
    );
  });

  it('3. executes identical bytecode across Etherlink (42793), Taiko (167000), Avalanche (43114) and rejects cross-chain EIP-712 replay', async () => {
    const chainIds = [42793, 167000, 43114] as const;
    const domainSeparators = new Set<Hex>();
    let etherlinkSig: Hex | null = null;

    for (const chainId of chainIds) {
      const evm = await LocalMultiChainEvm.create(chainId);
      const { contract: usdc } = await evm.deploy('MockUSDC', OPERATOR);
      const { contract: registry } = await evm.deploy('AgentCapabilityRegistry', OPERATOR);
      const { contract: guard } = await evm.deploy('AgentSessionGuard', OPERATOR, [
        registry.address,
      ]);

      const domSep = await guard.read<Hex>('domainSeparator');
      domainSeparators.add(domSep);

      await registry.send(OPERATOR, 'registerAgent', [
        AGENT,
        `ipfs://manifest-${chainId}`,
        keccak256(stringToHex(`cap-${chainId}`)),
        sha256Bytes32(`pk-${chainId}`),
      ]);
      await usdc.send(OPERATOR, 'mint', [OPERATOR, 50_000_000n]);
      await usdc.send(OPERATOR, 'approve', [guard.address, 50_000_000n]);
      await guard.send(OPERATOR, 'deposit', [usdc.address, 50_000_000n]);
      await guard.send(OPERATOR, 'setTargetSelectorAllowed', [
        AGENT,
        MERCHANT,
        ERC20_TRANSFER_SELECTOR,
        true,
      ]);

      const policy: SessionPolicyTypedData = {
        operator: OPERATOR,
        agent: AGENT,
        token: usdc.address,
        maxPerTx: 5_000_000n,
        maxPer24h: 15_000_000n,
        validAfter: evm.timestamp - 30n,
        validUntil: evm.timestamp + 86_400n,
        policyEpoch: 0n,
      };

      const nativeSig = await signSessionPolicy({
        operatorPrivateKey: OPERATOR_PK,
        chainId,
        verifyingContract: guard.address,
        policy,
      });

      if (chainId === 42793) {
        etherlinkSig = nativeSig;
      } else {
        // Replay of Etherlink (42793) signature on Taiko (167000) or Avalanche (43114) MUST revert!
        await expectRevert(
          guard.send(AGENT, 'executeGuardedPayment', [
            policy,
            etherlinkSig!,
            MERCHANT,
            1_000_000n,
            0n,
            hashResource('POST /v1/cross-chain-probe'),
            keccak256(stringToHex(`replay-${chainId}`)),
          ]),
          'InvalidSessionSignature'
        );
      }

      // Native chain signature succeeds and settles exact micro-USDC
      const out = await guard.send<Hex>(AGENT, 'executeGuardedPayment', [
        policy,
        nativeSig,
        MERCHANT,
        2_000_000n,
        0n,
        hashResource('POST /v1/native-settle'),
        keccak256(stringToHex(`ok-${chainId}`)),
      ]);
      expect(await guard.read<boolean>('settledReceipts', [out.decoded])).toBe(true);
      expect(await usdc.read<bigint>('balanceOf', [MERCHANT])).toBe(2_000_000n);
    }

    // All 3 chains must produce strictly distinct EIP-712 domain separators
    expect(domainSeparators.size).toBe(3);
  });

  it('4. enforces per-tx cap, true rolling 24h cap across hour-23 boundary, nonce replay, uint192 overflow & EIP-2 malleable-s rejection', async () => {
    const evm = await LocalMultiChainEvm.create(42793);
    const { contract: usdc } = await evm.deploy('MockUSDC', OPERATOR);
    const { contract: registry } = await evm.deploy('AgentCapabilityRegistry', OPERATOR);
    const { contract: guard } = await evm.deploy('AgentSessionGuard', OPERATOR, [registry.address]);

    await registry.send(OPERATOR, 'registerAgent', [
      AGENT,
      'ipfs://agent-limits',
      keccak256(stringToHex('cap')),
      sha256Bytes32('pk'),
    ]);
    await usdc.send(OPERATOR, 'mint', [OPERATOR, 100_000_000n]);
    await usdc.send(OPERATOR, 'approve', [guard.address, 100_000_000n]);
    await guard.send(OPERATOR, 'deposit', [usdc.address, 100_000_000n]);
    await guard.send(OPERATOR, 'setTargetSelectorAllowed', [
      AGENT,
      MERCHANT,
      ERC20_TRANSFER_SELECTOR,
      true,
    ]);

    const policy: SessionPolicyTypedData = {
      operator: OPERATOR,
      agent: AGENT,
      token: usdc.address,
      maxPerTx: 4_000_000n,
      maxPer24h: 6_000_000n,
      validAfter: evm.timestamp - 60n,
      validUntil: evm.timestamp + 200_000n,
      policyEpoch: 0n,
    };
    const sig = await signSessionPolicy({
      operatorPrivateKey: OPERATOR_PK,
      chainId: 42793,
      verifyingContract: guard.address,
      policy,
    });

    // Per-tx cap exceeded (4.000001 > 4.000000 USDC)
    await expectRevert(
      guard.send(AGENT, 'executeGuardedPayment', [
        policy,
        sig,
        MERCHANT,
        4_000_001n,
        0n,
        hashResource('r0'),
        keccak256(stringToHex('id0')),
      ]),
      'PerTxCapExceeded'
    );

    // Spend #1: 4 USDC at t=0
    await guard.send(AGENT, 'executeGuardedPayment', [
      policy,
      sig,
      MERCHANT,
      4_000_000n,
      0n,
      hashResource('r1'),
      keccak256(stringToHex('id1')),
    ]);

    // Nonce replay with nonce=0 must fail
    await expectRevert(
      guard.send(AGENT, 'executeGuardedPayment', [
        policy,
        sig,
        MERCHANT,
        1_000_000n,
        0n,
        hashResource('r-replay'),
        keccak256(stringToHex('id-replay')),
      ]),
      'InvalidNonce'
    );

    // Advance 23 hours (82,800s): still inside rolling 24h window -> 4 + 3 = 7 > 6 USDC MUST revert!
    evm.advanceTime(82_800n);
    await expectRevert(
      guard.send(AGENT, 'executeGuardedPayment', [
        policy,
        sig,
        MERCHANT,
        3_000_000n,
        1n,
        hashResource('r2'),
        keccak256(stringToHex('id2')),
      ]),
      'Rolling24hCapExceeded'
    );

    // Advance 3,601s more (total 86,401s > 24h): Spend #1 ages out -> 3 USDC succeeds!
    evm.advanceTime(3_601n);
    await guard.send(AGENT, 'executeGuardedPayment', [
      policy,
      sig,
      MERCHANT,
      3_000_000n,
      1n,
      hashResource('r3'),
      keccak256(stringToHex('id3')),
    ]);
    expect(await guard.read<bigint>('getRolling24hSpend', [OPERATOR, AGENT, usdc.address])).toBe(
      3_000_000n
    );

    // uint192 overflow protection (policy allows huge cap, contract still guards uint192)
    const overflowPolicy: SessionPolicyTypedData = {
      ...policy,
      maxPerTx: (1n << 200n),
      maxPer24h: (1n << 200n),
    };
    const overflowSig = await signSessionPolicy({
      operatorPrivateKey: OPERATOR_PK,
      chainId: 42793,
      verifyingContract: guard.address,
      policy: overflowPolicy,
    });
    await expectRevert(
      guard.send(AGENT, 'executeGuardedPayment', [
        overflowPolicy,
        overflowSig,
        MERCHANT,
        (1n << 193n),
        2n,
        hashResource('r-ovf'),
        keccak256(stringToHex('id-ovf')),
      ]),
      'AmountOverflow192'
    );

    // EIP-2 malleable-s signature rejection (set s = secp256k1n - 1, high-s!)
    const malleableSig = (`0x${'11'.repeat(32)}${'ff'.repeat(32)}1b`) as Hex;
    await expectRevert(
      guard.send(AGENT, 'executeGuardedPayment', [
        policy,
        malleableSig,
        MERCHANT,
        1_000_000n,
        2n,
        hashResource('r-mal'),
        keccak256(stringToHex('id-mal')),
      ]),
      'MalleableSignatureS'
    );

    // Wrong signer (OTHER_PK signing as OPERATOR) rejected
    const forgedSig = await signSessionPolicy({
      operatorPrivateKey: OTHER_PK,
      chainId: 42793,
      verifyingContract: guard.address,
      policy,
    });
    await expectRevert(
      guard.send(AGENT, 'executeGuardedPayment', [
        policy,
        forgedSig,
        MERCHANT,
        1_000_000n,
        2n,
        hashResource('r-forge'),
        keccak256(stringToHex('id-forge')),
      ]),
      'InvalidSessionSignature'
    );
  });

  it('5. enforces granular (target, bytes4 selector) allowlist and blocks real reentrancy attack in EVM', async () => {
    const evm = await LocalMultiChainEvm.create(42793);
    const { contract: usdc } = await evm.deploy('MockUSDC', OPERATOR);
    const { contract: registry } = await evm.deploy('AgentCapabilityRegistry', OPERATOR);
    const { contract: guard } = await evm.deploy('AgentSessionGuard', OPERATOR, [registry.address]);
    const { contract: target } = await evm.deploy('MaliciousReentrantTarget', OPERATOR);

    await registry.send(OPERATOR, 'registerAgent', [
      AGENT,
      'ipfs://agent-call',
      keccak256(stringToHex('cap-call')),
      sha256Bytes32('pk-call'),
    ]);
    await usdc.send(OPERATOR, 'mint', [OPERATOR, 20_000_000n]);
    await usdc.send(OPERATOR, 'approve', [guard.address, 20_000_000n]);
    await guard.send(OPERATOR, 'deposit', [usdc.address, 20_000_000n]);

    const benignData = encodeFunctionData({
      abi: target.abi,
      functionName: 'benignAction',
      args: [21n],
    });
    const forbiddenData = encodeFunctionData({
      abi: target.abi,
      functionName: 'forbiddenAdminAction',
      args: [],
    });
    const withdrawCalldata = encodeFunctionData({
      abi: guard.abi,
      functionName: 'withdraw',
      args: [usdc.address, 1_000_000n, UNAPPROVED],
    });
    const attackData = encodeFunctionData({
      abi: target.abi,
      functionName: 'attackReenter',
      args: [guard.address, withdrawCalldata],
    });

    const benignSelector = benignData.slice(0, 10) as Hex;
    const attackSelector = attackData.slice(0, 10) as Hex;

    // Allow ONLY benignAction and attackReenter (for reentrancy proof), NOT forbiddenAdminAction
    await guard.send(OPERATOR, 'batchSetTargetSelectors', [
      AGENT,
      [target.address, target.address],
      [benignSelector, attackSelector],
      true,
    ]);

    const policy: SessionPolicyTypedData = {
      operator: OPERATOR,
      agent: AGENT,
      token: usdc.address,
      maxPerTx: 5_000_000n,
      maxPer24h: 10_000_000n,
      validAfter: evm.timestamp - 60n,
      validUntil: evm.timestamp + 86_400n,
      policyEpoch: 0n,
    };
    const sig = await signSessionPolicy({
      operatorPrivateKey: OPERATOR_PK,
      chainId: 42793,
      verifyingContract: guard.address,
      policy,
    });

    // Unallowlisted selector on SAME target reverts with TargetSelectorNotAllowed
    await expectRevert(
      guard.send(AGENT, 'executeGuardedCall', [
        policy,
        sig,
        target.address,
        forbiddenData,
        0n,
        0n,
        keccak256(stringToHex('forb')),
      ]),
      'TargetSelectorNotAllowed'
    );

    // Self-call to guard or token contract rejected by ForbiddenCallTarget
    await expectRevert(
      guard.send(AGENT, 'executeGuardedCall', [
        policy,
        sig,
        guard.address,
        withdrawCalldata,
        0n,
        0n,
        keccak256(stringToHex('self')),
      ]),
      'ForbiddenCallTarget'
    );

    // Allowlisted benignAction succeeds
    await guard.send(AGENT, 'executeGuardedCall', [
      policy,
      sig,
      target.address,
      benignData,
      1_000_000n,
      0n,
      keccak256(stringToHex('benign')),
    ]);
    expect(await target.read<bigint>('benignCalls')).toBe(1n);
    expect(await usdc.read<bigint>('balanceOf', [target.address])).toBe(1_000_000n);

    // Real reentrancy attack inside executeGuardedCall is blocked with ExternalCallFailed wrapping ReentrancyBlocked()
    const rev = await expectRevert(
      guard.send(AGENT, 'executeGuardedCall', [
        policy,
        sig,
        target.address,
        attackData,
        500_000n,
        1n,
        keccak256(stringToHex('reenter')),
      ]),
      'ExternalCallFailed'
    );
    // Verify inner revert payload begins with ReentrancyBlocked() 4-byte selector
    const reentrancySelector = keccak256(stringToHex('ReentrancyBlocked()')).slice(0, 10);
    expect(String(rev.errorArgs[0]).toLowerCase()).toBe(reentrancySelector.toLowerCase());
  });

  it('6. enforces instant circuit-breaker freeze, epoch invalidation & non-custodial withdrawal escape hatch', async () => {
    const evm = await LocalMultiChainEvm.create(42793);
    const { contract: usdc } = await evm.deploy('MockUSDC', OPERATOR);
    const { contract: registry } = await evm.deploy('AgentCapabilityRegistry', OPERATOR);
    const { contract: guard } = await evm.deploy('AgentSessionGuard', OPERATOR, [registry.address]);

    await registry.send(OPERATOR, 'registerAgent', [
      AGENT,
      'ipfs://agent-cb',
      keccak256(stringToHex('cap-cb')),
      sha256Bytes32('pk-cb'),
    ]);
    await usdc.send(OPERATOR, 'mint', [OPERATOR, 10_000_000n]);
    await usdc.send(OPERATOR, 'approve', [guard.address, 10_000_000n]);
    await guard.send(OPERATOR, 'deposit', [usdc.address, 10_000_000n]);
    await guard.send(OPERATOR, 'setTargetSelectorAllowed', [
      AGENT,
      MERCHANT,
      ERC20_TRANSFER_SELECTOR,
      true,
    ]);

    const policy: SessionPolicyTypedData = {
      operator: OPERATOR,
      agent: AGENT,
      token: usdc.address,
      maxPerTx: 2_000_000n,
      maxPer24h: 10_000_000n,
      validAfter: evm.timestamp - 60n,
      validUntil: evm.timestamp + 86_400n,
      policyEpoch: 0n,
    };
    const sig = await signSessionPolicy({
      operatorPrivateKey: OPERATOR_PK,
      chainId: 42793,
      verifyingContract: guard.address,
      policy,
    });

    // Freeze agent -> blocked
    await guard.send(OPERATOR, 'setAgentFrozen', [AGENT, true]);
    await expectRevert(
      guard.send(AGENT, 'executeGuardedPayment', [
        policy,
        sig,
        MERCHANT,
        1_000_000n,
        0n,
        hashResource('r-f1'),
        keccak256(stringToHex('f1')),
      ]),
      'AgentCircuitBreakerActive'
    );
    await guard.send(OPERATOR, 'setAgentFrozen', [AGENT, false]);

    // Freeze entire operator -> blocked
    await guard.send(OPERATOR, 'setOperatorFrozen', [true]);
    await expectRevert(
      guard.send(AGENT, 'executeGuardedPayment', [
        policy,
        sig,
        MERCHANT,
        1_000_000n,
        0n,
        hashResource('r-f2'),
        keccak256(stringToHex('f2')),
      ]),
      'OperatorCircuitBreakerActive'
    );

    // Non-custodial escape hatch: operator withdraws 100% WHILE frozen!
    await guard.send(OPERATOR, 'withdraw', [usdc.address, 10_000_000n, OPERATOR]);
    expect(await usdc.read<bigint>('balanceOf', [OPERATOR])).toBe(10_000_000n);
    expect(await guard.read<bigint>('operatorDeposits', [OPERATOR, usdc.address])).toBe(0n);

    // Unfreeze + bumpPolicyEpoch -> old sig permanently rejected with PolicyEpochMismatch
    await guard.send(OPERATOR, 'setOperatorFrozen', [false]);
    await guard.send(OPERATOR, 'bumpPolicyEpoch');
    await expectRevert(
      guard.send(AGENT, 'executeGuardedPayment', [
        policy,
        sig,
        MERCHANT,
        1_000_000n,
        0n,
        hashResource('r-ep'),
        keccak256(stringToHex('ep')),
      ]),
      'PolicyEpochMismatch'
    );
  });

  it('7. verifies DeliverableHashEscrow SHA-256 preimage check, happy-path release & unregistered worker block', async () => {
    const evm = await LocalMultiChainEvm.create(42793);
    const { contract: usdc } = await evm.deploy('MockUSDC', OPERATOR);
    const { contract: registry } = await evm.deploy('AgentCapabilityRegistry', OPERATOR);
    const { contract: escrow } = await evm.deploy('DeliverableHashEscrow', OPERATOR, [
      registry.address,
      FEE_RECIPIENT,
    ]);

    await usdc.send(OPERATOR, 'mint', [OPERATOR, 10_000_000n]);
    await usdc.send(OPERATOR, 'approve', [escrow.address, 10_000_000n]);

    // Unregistered worker rejected
    await expectRevert(
      escrow.send(OPERATOR, 'createAndFundJob', [
        AGENT,
        ARBITER,
        usdc.address,
        5_000_000n,
        100,
        evm.timestamp + 3600n,
        600n,
        keccak256(stringToHex('spec')),
      ]),
      'WorkerNotActiveAgent'
    );

    await registry.send(OPERATOR, 'registerAgent', [
      AGENT,
      'ipfs://worker',
      keccak256(stringToHex('cap')),
      sha256Bytes32('pk'),
    ]);

    const jobTx = await escrow.send<bigint>(OPERATOR, 'createAndFundJob', [
      AGENT,
      ARBITER,
      usdc.address,
      5_000_000n,
      100, // 1.00%
      evm.timestamp + 3600n,
      600n,
      keccak256(stringToHex('spec')),
    ]);
    const jobId = jobTx.decoded;

    const payload = Buffer.from('exact-deliverable-artifact-bytes', 'utf8');
    const sha = sha256Bytes32(payload);
    await escrow.send(AGENT, 'submitDeliverable', [
      jobId,
      sha,
      keccak256(stringToHex('ipfs://artifact')),
    ]);

    expect(
      await escrow.read<boolean>('verifyDeliverablePreimage', [
        jobId,
        `0x${payload.toString('hex')}`,
      ])
    ).toBe(true);
    expect(
      await escrow.read<boolean>('verifyDeliverablePreimage', [
        jobId,
        `0x${Buffer.from('exact-deliverable-artifact-byteX', 'utf8').toString('hex')}`,
      ])
    ).toBe(false);

    await escrow.send(OPERATOR, 'approveAndRelease', [jobId]);
    expect(await usdc.read<bigint>('balanceOf', [AGENT])).toBe(4_950_000n);
    expect(await usdc.read<bigint>('balanceOf', [FEE_RECIPIENT])).toBe(50_000n);
    expect(await usdc.read<bigint>('balanceOf', [escrow.address])).toBe(0n);
  });

  it('8. proves 0-dust anti-ghosting timeout payout on prime/odd amount (7,777,777 micro-USDC @ 137 bps)', async () => {
    const evm = await LocalMultiChainEvm.create(167000); // Taiko Alethia
    const { contract: usdc } = await evm.deploy('MockUSDC', OPERATOR);
    const { contract: registry } = await evm.deploy('AgentCapabilityRegistry', OPERATOR);
    const { contract: escrow } = await evm.deploy('DeliverableHashEscrow', OPERATOR, [
      registry.address,
      FEE_RECIPIENT,
    ]);

    await registry.send(OPERATOR, 'registerAgent', [
      AGENT,
      'ipfs://worker-taiko',
      keccak256(stringToHex('cap')),
      sha256Bytes32('pk'),
    ]);
    const oddAmount = 7_777_777n;
    await usdc.send(OPERATOR, 'mint', [OPERATOR, oddAmount]);
    await usdc.send(OPERATOR, 'approve', [escrow.address, oddAmount]);

    const jobTx = await escrow.send<bigint>(OPERATOR, 'createAndFundJob', [
      AGENT,
      ARBITER,
      usdc.address,
      oddAmount,
      137, // 1.37% odd fee bps
      evm.timestamp + 3600n,
      900n,
      keccak256(stringToHex('spec-odd')),
    ]);
    const jobId = jobTx.decoded;
    await escrow.send(AGENT, 'submitDeliverable', [
      jobId,
      sha256Bytes32('taiko-deliverable'),
      keccak256(stringToHex('ipfs://taiko-deliv')),
    ]);

    // Too early -> reverts
    evm.advanceTime(899n);
    await expectRevert(
      escrow.send(AGENT, 'claimTimeoutRelease', [jobId]),
      'ReviewWindowNotElapsed'
    );

    // After review window -> settles with 0 wei dust
    evm.advanceTime(2n);
    await escrow.send(AGENT, 'claimTimeoutRelease', [jobId]);

    const workerBal = await usdc.read<bigint>('balanceOf', [AGENT]);
    const feeBal = await usdc.read<bigint>('balanceOf', [FEE_RECIPIENT]);
    const escrowDust = await usdc.read<bigint>('balanceOf', [escrow.address]);

    expect(workerBal + feeBal).toBe(oddAmount);
    expect(escrowDust).toBe(0n);
  });

  it('9. proves dispute freeze, 0-dust arbiter split on odd amount (1,000,003 micro-USDC) & missed-deadline refund', async () => {
    const evm = await LocalMultiChainEvm.create(43114); // Avalanche C-Chain
    const { contract: usdc } = await evm.deploy('MockUSDC', OPERATOR);
    const { contract: registry } = await evm.deploy('AgentCapabilityRegistry', OPERATOR);
    const { contract: escrow } = await evm.deploy('DeliverableHashEscrow', OPERATOR, [
      registry.address,
      FEE_RECIPIENT,
    ]);

    await registry.send(OPERATOR, 'registerAgent', [
      AGENT,
      'ipfs://worker-avax',
      keccak256(stringToHex('cap')),
      sha256Bytes32('pk'),
    ]);

    const oddAmount = 1_000_003n;
    const refundJobAmount = 2_500_000n;
    await usdc.send(OPERATOR, 'mint', [OPERATOR, oddAmount + refundJobAmount]);
    await usdc.send(OPERATOR, 'approve', [escrow.address, oddAmount + refundJobAmount]);

    // Job 1: Dispute freeze + 0-dust arbiter split
    const j1 = (
      await escrow.send<bigint>(OPERATOR, 'createAndFundJob', [
        AGENT,
        ARBITER,
        usdc.address,
        oddAmount,
        125, // 1.25%
        evm.timestamp + 3600n,
        600n,
        keccak256(stringToHex('spec-dispute')),
      ])
    ).decoded;
    await escrow.send(AGENT, 'submitDeliverable', [
      j1,
      sha256Bytes32('disputed-deliverable'),
      keccak256(stringToHex('ipfs://disputed')),
    ]);
    await escrow.send(OPERATOR, 'freezeDispute', [j1, keccak256(stringToHex('incomplete-spec'))]);

    // Timeout claim blocked while frozen in DISPUTED status
    evm.advanceTime(1200n);
    await expectRevert(
      escrow.send(AGENT, 'claimTimeoutRelease', [j1]),
      'InvalidJobStatus'
    );

    // Arbiter resolves 33.33% to worker, remainder to client -> 0 wei dust!
    const clientBalBefore = await usdc.read<bigint>('balanceOf', [OPERATOR]);
    await escrow.send(ARBITER, 'resolveDispute', [j1, 3333]);
    const workerBal = await usdc.read<bigint>('balanceOf', [AGENT]);
    const clientDelta = (await usdc.read<bigint>('balanceOf', [OPERATOR])) - clientBalBefore;
    const feeBal = await usdc.read<bigint>('balanceOf', [FEE_RECIPIENT]);

    expect(workerBal + clientDelta + feeBal).toBe(oddAmount);

    // Job 2: Worker misses deadline -> client reclaims 100% with 0 fee
    const j2 = (
      await escrow.send<bigint>(OPERATOR, 'createAndFundJob', [
        AGENT,
        ARBITER,
        usdc.address,
        refundJobAmount,
        125,
        evm.timestamp + 1000n,
        600n,
        keccak256(stringToHex('spec-missed')),
      ])
    ).decoded;
    evm.advanceTime(1001n);
    const beforeRefund = await usdc.read<bigint>('balanceOf', [OPERATOR]);
    await escrow.send(OPERATOR, 'claimDeadlineRefund', [j2]);
    expect((await usdc.read<bigint>('balanceOf', [OPERATOR])) - beforeRefund).toBe(refundJobAmount);
    expect(await usdc.read<bigint>('balanceOf', [escrow.address])).toBe(0n);
  });
});
