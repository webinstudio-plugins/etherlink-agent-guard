# EtherlinkAgentGuard (`@webinstudio/etherlink-agent-guard`)

> **Non-Custodial EIP-712 Session Policy Guard, 0-Dust Deliverable-Hash Escrow, ERC-8004 Capability Registry & Sub-Millisecond `x402` Prompt-Injection Firewall for Tezos Etherlink (`42793`), Taiko Alethia (`167000`), and Avalanche C-Chain (`43114`).**

- **Author / Organization:** **WebinStudio** (`웹인스튜디오`, Business Reg. `145-65-00656`, Founder `Juhan Lee`, Republic of Korea)
- **License:** **MIT** (100% Open Source Developer Safety Tooling & Public Good)
- **Scope Boundary:** Strictly **non-custodial developer safety infrastructure** (`Infrastructure & Tooling` / `Developer Experience`) — **zero pooled user liquidity, zero AMM/lending/yield/oracle/staking logic, and zero protocol treasury custody**. Every operator's deposit is strictly isolated and withdrawable even while frozen or after agent revocation.

---

## 1. Architecture Overview

1. **`contracts/AgentSessionGuard.sol` (`10,650 B` runtime · `43.3%` EIP-170):**
   - On-chain **EIP-712 typed-data `SessionPolicy`** verification dynamically bound to `block.chainid` (rejecting cross-chain replay across `42793` / `167000` / `43114`) with EIP-2 low-`s` malleability protection.
   - Enforces **per-tx cap**, **true 24-hour rolling window spend cap** (immune to UTC-midnight double-spend bursts), **granular `(address target, bytes4 selector)` allowlist**, **monotonic nonce replay guard**, **reentrancy locking**, **policy-epoch invalidation**, and an **instant operator/agent circuit-breaker freeze** with a permanent non-custodial withdrawal escape hatch.
2. **`contracts/DeliverableHashEscrow.sol` (`6,566 B` runtime · `26.7%` EIP-170):**
   - Non-custodial per-job milestone escrow with EVM native `sha256` (`0x02`) preimage verification (`verifyDeliverablePreimage`), anti-ghosting worker timeout release, bilateral dispute freeze, missed-deadline refund, and mathematically guaranteed **`0` micro-USDC dust** basis-point fee & split math (`worker + client + fee == amount`).
3. **`contracts/AgentCapabilityRegistry.sol` (`4,392 B` runtime · `17.9%` EIP-170):**
   - Lightweight ERC-8004 compatible agent manifest lifecycle (register, update, pause, irreversible revoke) + monotonic on-chain anchoring of off-chain **Ed25519 + SHA-256** audit chain heads (`anchorAuditRoot`).
4. **`sdk/` (`TypeScript` + `viem` + `@ethereumjs/evm` + Node native Ed25519):**
   - Canonical `viem` presets for **Etherlink Mainnet (`42793`) / Shadownet (`127823`)**, **Taiko Alethia (`167000`) / Hoodi (`167013`)**, and **Avalanche C-Chain (`43114`) / Fuji (`43113`)**.
   - Drop-in `x402` HTTP `402 -> 200 / 403` middleware (`X402GuardMiddleware` + `createExpressX402GuardAdapter`).
   - Deterministic sub-millisecond `PromptFirewall` (EN/KR, Base64, multi-pass URL `%xx`, Cyrillic/Greek homoglyphs, zero-width/bidi Trojan Source, foreign EVM address-redirect hijacks).
   - Native Node **Ed25519 + SHA-256** tamper-evident `Ed25519AuditChain` + CLI (`compile-check`, `simulate`, `verify-chain`, `benchmark`).

---

## 2. Verified Real `solc 0.8.24` & Multi-Chain `@ethereumjs/evm` Metrics

| Contract | Init Bytes | Runtime Bytes | EIP-170 (`24,576 B`) | ABI Entries | Deploy Gas | Runtime SHA-256 (prefix) |
| :--- | ---: | ---: | :---: | ---: | ---: | :--- |
| `AgentCapabilityRegistry` | `4,421` | `4,392` | `17.9%` | `24` | `879,314` | `5c160af7833fe354...` |
| `AgentSessionGuard` | `11,036` | `10,650` | `43.3%` | `61` | `2,154,942` | `fd67d4950dc615ed...` |
| `DeliverableHashEscrow` | `6,846` | `6,566` | `26.7%` | `38` | `1,359,299` | `f9a37519fb230493...` |
| `SafeERC20Minimal` (lib) | `135` | `85` | `0.3%` | `3` | — | `080ba54f7353fe9b...` |

### Measured Runtime & Benchmark Numbers (`node dist/sdk/cli.js`)

| Subsystem | Metric | Exact Measured Value |
| :--- | :--- | :--- |
| **Solidity Compilation** | `solc 0.8.24` (`evmVersion: shanghai`, `runs: 200`) | **`0` Errors · `0` Warnings** |
| **Vitest Suite** | `vitest run --maxWorkers=2` | **`3/3` Files · `21/21` Tests PASS (`100%`)** |
| **`AgentSessionGuard.executeGuardedPayment`** | Etherlink `42793` / Taiko `167000` / Avalanche `43114` | Cold: **`148,920 – 148,940` gas** · Warm (2nd): **`73,503` gas** · `p50 = 5.541 ms` |
| **Cross-Chain EIP-712 Replay Proof** | Chain `42793` sig submitted on `167000` & `43114` | **Reverts `InvalidSessionSignature()`** |
| **Reentrancy Attack Proof** | `MaliciousReentrantTarget` inside `executeGuardedCall` | **Reverts `ReentrancyBlocked()`** |
| **`DeliverableHashEscrow.claimTimeoutRelease`** | Prime/odd `7,777,777` micro-USDC @ `137 bps` | **`57,346` gas** · **`0` micro-USDC dust** |
| **`PromptFirewall` (`1,000` iterations)** | `700` attacks + `300` clean (EN/KR/B64/URL/Homoglyph/ZW/Redirect) | **`700/700` blocked (`100%`)** · `0%` FP · **`80,572 ops/sec`** · `p50 = 3.10 µs`, `p99 = 51.40 µs` |
| **`Ed25519AuditChain` (`100` entries)** | Native Node Ed25519 + SHA-256 chain + on-chain anchor | Sign `p50 = 0.061 ms` · Verify 100 = **`7.835 ms`** · Anchor **`71,365` gas** |
| **Process Peak RSS** | Full benchmark including `@ethereumjs/evm` | **`128.8 MB`** (`< 500 MB` CPU-only guard) |

---

## 3. Quickstart Commands

```bash
npm install
npm run compile                       # Real solc 0.8.24 compile (strict 0-error / 0-warning)
npm run typecheck                     # tsc --noEmit (strict mode)
npm run build                         # Compile contracts + emit ESM/d.ts SDK
npm test                              # vitest run --maxWorkers=2 (21 tests across 3 chain IDs)

node dist/sdk/cli.js compile-check
node dist/sdk/cli.js simulate
node dist/sdk/cli.js verify-chain
node dist/sdk/cli.js benchmark --iterations 1000

# Dry-run deployment plans (zero transactions broadcast unless --broadcast is passed)
node dist/scripts/deploy-multichain.js --network etherlink-shadownet
node dist/scripts/deploy-multichain.js --network taiko-hoodi
node dist/scripts/deploy-multichain.js --network avalanche-fuji
```

---

## 4. Grant Documentation & Submission Artifacts

- `COMPETITION_INTEL.md` — Verified rules, deadlines, RPCs, chain IDs & canonical USDC contracts for Tezos/Etherlink, Taiko, and Avalanche.
- `TEZOS_ETHERLINK_GRANT_30K_COPYPASTE.md` — Primary `$30,000 USD` Tezos Foundation Q4 (`2026-12-31`) submission pack (`Infrastructure & Tooling` / `Developer Experience`).
- `TAIKO_AI_GRANT_25K_COPYPASTE.md` — `$25,000 USD` Taiko Cycle 3 `AI` Track submission pack.
- `AVALANCHE_TEAM1_GRANT_10K_COPYPASTE.md` — `$10,000 USD` Avalanche Team1 Mini Grants rapid milestone pack.
- `DEPLOY_AND_SUBMIT.md` — `$0` testnet deployment & portal submission checklists.
- `release/WebinStudio_EtherlinkAgentGuard_Grant_Deck.pdf` — Print-ready 8-slide 16:9 reviewer deck (`0/8` overflow, `0.266 MB`, visually QA'd).
- `BUILD_REPORT.md` — Full local compilation, EVM execution, PDF QA & attribution firewall verification report.
