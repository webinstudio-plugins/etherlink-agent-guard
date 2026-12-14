import { describe, it, expect } from 'vitest';
import { runBenchmark, runCompileCheck, runSimulation, runVerifyChain } from '../sdk/cli.js';

describe('EtherlinkAgentGuard CLI End-to-End Commands', () => {
  it('18. runs compile-check with 0 errors and 0 warnings', () => {
    const out = runCompileCheck();
    expect(out.status).toBe('PASS');
    expect(out.errorsCount).toBe(0);
    expect(out.warningsCount).toBe(0);
  });

  it('19. runs full multi-chain simulate across Etherlink (42793), Taiko (167000) and Avalanche (43114)', async () => {
    const out = await runSimulation();
    expect(out.status).toBe('PASS');
    expect(out.crossChainReplayBlockedOnTaiko).toBe(true);
    const chains = out.chains as Record<
      string,
      {
        escrowDustMicroUsdc: string;
        escrowPreimageMatch: boolean;
        auditChainValid: boolean;
        x402Statuses: { challenge: number; settled: number; promptAttack: number; replayBlocked: number };
      }
    >;
    for (const key of ['etherlink-mainnet', 'taiko-alethia', 'avalanche-cchain']) {
      expect(chains[key].escrowDustMicroUsdc).toBe('0');
      expect(chains[key].escrowPreimageMatch).toBe(true);
      expect(chains[key].auditChainValid).toBe(true);
      expect(chains[key].x402Statuses).toEqual({
        challenge: 402,
        settled: 200,
        promptAttack: 403,
        replayBlocked: 403,
      });
    }
  });

  it('20. runs verify-chain and proves 1-micro-USDC tamper detection at exact index 2', () => {
    const out = runVerifyChain();
    expect(out.status).toBe('PASS');
    expect(out.originalChainValid).toBe(true);
    expect(out.tamperDetected).toBe(true);
    expect(out.tamperFirstErrorIndex).toBe(2);
  });

  it('21. runs benchmark (firewall, Ed25519 chain, Etherlink 42793 EVM) within <500 MB RAM guard', async () => {
    const out = await runBenchmark(500);
    expect(out.status).toBe('PASS');
    const fw = out.promptFirewall as {
      attacksBlocked: number;
      attacksExpected: number;
      cleanAllowed: number;
      cleanExpected: number;
    };
    expect(fw.attacksBlocked).toBe(fw.attacksExpected);
    expect(fw.cleanAllowed).toBe(fw.cleanExpected);
    expect(out.processRssMb as number).toBeLessThan(500);
  });
});
