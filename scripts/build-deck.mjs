import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const RELEASE_DIR = path.join(ROOT_DIR, 'release');
const HTML_PATH = path.join(RELEASE_DIR, 'WebinStudio_EtherlinkAgentGuard_Grant_Deck.html');

function buildHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>EtherlinkAgentGuard — Tezos Foundation ($30K) & Multi-Chain Grant Deck | WebinStudio</title>
<style>
  @page {
    size: 1280px 720px;
    margin: 0;
  }
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  :root {
    --ink: #0B1324;
    --ink-soft: #334155;
    --muted: #64748B;
    --bg: #F8FAFC;
    --surface: #FFFFFF;
    --border: #E2E8F0;
    --emerald: #059669;
    --emerald-bright: #10B981;
    --emerald-tint: #ECFDF5;
    --teal-dark: #064E3B;
    --taiko: #C026D3;
    --taiko-tint: #FDF4FF;
    --avax: #DC2626;
    --avax-tint: #FEF2F2;
    --amber: #D97706;
    --amber-tint: #FFFBEB;
    --slate-dark: #0F172A;
    --slate-mid: #1E293B;
  }
  html, body {
    width: 1280px;
    background: #CBD5E1;
    font-family: "Segoe UI", "Inter", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
    color: var(--ink);
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .slide {
    width: 1280px;
    height: 720px;
    position: relative;
    overflow: hidden;
    page-break-after: always;
    break-after: page;
    background: var(--bg);
    display: flex;
    flex-direction: column;
  }
  .slide:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  /* Cover Slide */
  .slide-cover {
    background: linear-gradient(135deg, #071222 0%, #0D1E34 55%, #072B24 100%);
    color: #F8FAFC;
    padding: 46px 56px 38px 56px;
    justify-content: space-between;
  }
  .cover-grid-overlay {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(16, 185, 129, 0.06) 1px, transparent 1px),
      linear-gradient(90deg, rgba(16, 185, 129, 0.06) 1px, transparent 1px);
    background-size: 40px 40px;
    pointer-events: none;
  }
  .cover-top {
    position: relative;
    z-index: 2;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .brand-pill {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(52, 211, 153, 0.45);
    color: #6EE7B7;
    padding: 7px 16px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .dot-live {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #34D399;
  }
  .cutoff-badge {
    background: rgba(245, 158, 11, 0.18);
    border: 1px solid rgba(251, 191, 36, 0.5);
    color: #FDE68A;
    padding: 7px 16px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 700;
  }
  .cover-hero {
    position: relative;
    z-index: 2;
    max-width: 1080px;
  }
  .cover-kicker {
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.12em;
    color: #34D399;
    text-transform: uppercase;
    margin-bottom: 14px;
  }
  .cover-title {
    font-size: 56px;
    font-weight: 800;
    line-height: 1.06;
    letter-spacing: -0.025em;
    color: #FFFFFF;
    margin-bottom: 18px;
  }
  .cover-title span {
    color: #34D399;
  }
  .cover-sub {
    font-size: 20px;
    line-height: 1.45;
    color: #CBD5E1;
    max-width: 920px;
    margin-bottom: 28px;
  }
  .grant-pill-row {
    display: grid;
    grid-template-columns: 1.35fr 1fr 1fr;
    gap: 16px;
  }
  .grant-pill {
    background: rgba(15, 23, 42, 0.72);
    border: 1px solid rgba(148, 163, 184, 0.25);
    border-left: 4px solid #34D399;
    border-radius: 10px;
    padding: 14px 18px;
  }
  .grant-pill.taiko { border-left-color: #E879F9; }
  .grant-pill.avax { border-left-color: #F87171; }
  .grant-pill-label {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #94A3B8;
    margin-bottom: 4px;
  }
  .grant-pill-title {
    font-size: 16px;
    font-weight: 700;
    color: #FFFFFF;
    margin-bottom: 3px;
  }
  .grant-pill-meta {
    font-size: 12.5px;
    color: #CBD5E1;
  }
  .cover-footer {
    position: relative;
    z-index: 2;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px;
    border-top: 1px solid rgba(148, 163, 184, 0.22);
    padding-top: 18px;
  }
  .cover-stat-val {
    font-size: 20px;
    font-weight: 800;
    color: #34D399;
  }
  .cover-stat-lbl {
    font-size: 12px;
    color: #94A3B8;
    margin-top: 2px;
  }

  /* Standard Content Slide Header & Footer */
  .slide-header {
    background: var(--slate-dark);
    color: #FFFFFF;
    padding: 20px 44px 18px 44px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    border-bottom: 3px solid var(--emerald-bright);
    flex-shrink: 0;
  }
  .hdr-kicker {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #34D399;
    margin-bottom: 4px;
  }
  .hdr-title {
    font-size: 26px;
    font-weight: 800;
    letter-spacing: -0.015em;
    line-height: 1.15;
  }
  .hdr-tag {
    font-size: 12px;
    font-weight: 600;
    color: #CBD5E1;
    background: rgba(255,255,255,0.08);
    border: 1px solid rgba(255,255,255,0.16);
    padding: 5px 12px;
    border-radius: 6px;
    white-space: nowrap;
  }
  .slide-body {
    flex: 1;
    padding: 22px 44px 16px 44px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-height: 0;
  }
  .slide-footer {
    height: 36px;
    padding: 0 44px;
    background: #F1F5F9;
    border-top: 1px solid var(--border);
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11.5px;
    color: var(--muted);
    flex-shrink: 0;
  }
  .slide-footer strong { color: var(--ink-soft); }

  /* Reusable Layout Primitives */
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
  .grid-2-wide { display: grid; grid-template-columns: 1.25fr 0.95fr; gap: 20px; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
  .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px 18px;
  }
  .card-emerald {
    background: var(--emerald-tint);
    border: 1px solid #A7F3D0;
    border-left: 4px solid var(--emerald);
  }
  .card-dark {
    background: var(--slate-dark);
    border: 1px solid #334155;
    color: #F8FAFC;
  }
  .card-amber {
    background: var(--amber-tint);
    border: 1px solid #FDE68A;
    border-left: 4px solid var(--amber);
  }
  .card-title {
    font-size: 15px;
    font-weight: 800;
    color: var(--ink);
    margin-bottom: 8px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .card-dark .card-title { color: #FFFFFF; }
  .badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .badge-green { background: #D1FAE5; color: #065F46; }
  .badge-purple { background: #FAE8FF; color: #86198F; }
  .badge-red { background: #FEE2E2; color: #991B1B; }
  .badge-slate { background: #E2E8F0; color: #334155; }
  .badge-amber { background: #FEF3C7; color: #92400E; }

  p, li {
    font-size: 13px;
    line-height: 1.45;
    color: var(--ink-soft);
  }
  .card-dark p, .card-dark li { color: #CBD5E1; }
  ul.clean {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  ul.clean li {
    padding-left: 15px;
    position: relative;
  }
  ul.clean li::before {
    content: "";
    position: absolute;
    left: 0;
    top: 7px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--emerald);
  }
  .mono {
    font-family: "Consolas", "Cascadia Code", "SFMono-Regular", monospace;
    font-size: 11.5px;
    background: #F1F5F9;
    padding: 1px 5px;
    border-radius: 4px;
    color: #0F172A;
  }
  .card-dark .mono {
    background: rgba(255,255,255,0.12);
    color: #6EE7B7;
  }

  /* Compact Tables */
  table.data {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }
  table.data th {
    text-align: left;
    background: #F1F5F9;
    color: var(--ink);
    font-weight: 700;
    padding: 7px 10px;
    border-bottom: 2px solid #CBD5E1;
    font-size: 11.5px;
  }
  table.data td {
    padding: 7px 10px;
    border-bottom: 1px solid var(--border);
    color: var(--ink-soft);
    vertical-align: middle;
  }
  table.data tr:last-child td { border-bottom: none; }
  table.data td.num, table.data th.num { text-align: right; font-variant-numeric: tabular-nums; }

  .kpi-box {
    background: var(--surface);
    border: 1px solid var(--border);
    border-top: 3px solid var(--emerald);
    border-radius: 8px;
    padding: 12px 14px;
  }
  .kpi-val {
    font-size: 24px;
    font-weight: 800;
    color: var(--ink);
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }
  .kpi-val.emerald { color: var(--emerald); }
  .kpi-lbl {
    font-size: 11.5px;
    color: var(--muted);
    margin-top: 4px;
    font-weight: 600;
  }

  .bar-track {
    width: 100%;
    height: 8px;
    background: #E2E8F0;
    border-radius: 999px;
    overflow: hidden;
    margin-top: 4px;
  }
  .bar-fill {
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #059669, #34D399);
  }
  .bar-fill.purple { background: linear-gradient(90deg, #A21CAF, #E879F9); }
  .bar-fill.red { background: linear-gradient(90deg, #B91C1C, #F87171); }

  .chain-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-top: 4px solid var(--emerald);
    border-radius: 10px;
    padding: 15px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .chain-card.taiko { border-top-color: var(--taiko); }
  .chain-card.avax { border-top-color: var(--avax); }
  .kv-row {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    padding: 4px 0;
    border-bottom: 1px dashed #E2E8F0;
    gap: 8px;
  }
  .kv-row:last-child { border-bottom: none; }
  .kv-k { color: var(--muted); font-weight: 600; white-space: nowrap; }
  .kv-v { color: var(--ink); font-weight: 700; text-align: right; word-break: break-all; }

  .strip-banner {
    background: #0F172A;
    color: #E2E8F0;
    border-radius: 8px;
    padding: 11px 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12.5px;
    gap: 16px;
  }
  .strip-banner strong { color: #34D399; }
</style>
</head>
<body>

<!-- ===================== SLIDE 1: COVER ===================== -->
<section class="slide slide-cover" data-slide="1">
  <div class="cover-grid-overlay"></div>
  <div class="cover-top">
    <div class="brand-pill"><span class="dot-live"></span>WebinStudio · Open-Source EVM Agent Security</div>
    <div class="cutoff-badge">Primary Priority: Tezos Q4 Cutoff · 2026-12-31 (Jan 2027 TAC)</div>
  </div>

  <div class="cover-hero">
    <div class="cover-kicker">Infrastructure &amp; Tooling · Developer Experience · MIT Public Good</div>
    <h1 class="cover-title"><span>EtherlinkAgentGuard</span></h1>
    <p class="cover-sub">
      Non-Custodial EIP-712 Session Policy Guard, 0-Dust Deliverable-Hash Escrow, ERC-8004 Capability Registry &amp; Sub-Millisecond <code style="color:#6EE7B7;font-family:Consolas,monospace;">x402</code> Prompt-Injection Firewall for Tezos Etherlink &amp; Multi-Chain EVM Rollups.
    </p>
    <div class="grant-pill-row">
      <div class="grant-pill">
        <div class="grant-pill-label">Primary Grant · Q4 Cutoff Dec 31</div>
        <div class="grant-pill-title">Tezos Foundation Ecosystem ($30,000)</div>
        <div class="grant-pill-meta">Etherlink Mainnet 42793 / Shadownet 127823 · 3 Milestones (12 wks)</div>
      </div>
      <div class="grant-pill taiko">
        <div class="grant-pill-label">Chained Cascade #2 · Rolling</div>
        <div class="grant-pill-title">Taiko Cycle 3 AI Track ($25,000)</div>
        <div class="grant-pill-meta">Taiko Alethia 167000 / Hoodi 167013 · MIT Open Source</div>
      </div>
      <div class="grant-pill avax">
        <div class="grant-pill-label">Chained Cascade #3 · Rolling</div>
        <div class="grant-pill-title">Avalanche Team1 Mini ($10,000)</div>
        <div class="grant-pill-meta">C-Chain 43114 / Fuji 43113 · Native Circle USDC</div>
      </div>
    </div>
  </div>

  <div class="cover-footer">
    <div>
      <div class="cover-stat-val">solc 0.8.24 · 0 Warn</div>
      <div class="cover-stat-lbl">3 production contracts &lt;= 43.3% EIP-170</div>
    </div>
    <div>
      <div class="cover-stat-val">21 / 21 EVM PASS</div>
      <div class="cover-stat-lbl">Real @ethereumjs/evm across 3 chain IDs</div>
    </div>
    <div>
      <div class="cover-stat-val">80,572 ops/sec</div>
      <div class="cover-stat-lbl">PromptFirewall · 700/700 blocked (p50 3.1 µs)</div>
    </div>
    <div>
      <div class="cover-stat-val">WebinStudio (KR)</div>
      <div class="cover-stat-lbl">Reg. 145-65-00656 · Juhan Lee · MIT License</div>
    </div>
  </div>
</section>

<!-- ===================== SLIDE 2: PROBLEM & ETHERLINK FIT ===================== -->
<section class="slide" data-slide="2">
  <div class="slide-header">
    <div>
      <div class="hdr-kicker">01 · Problem &amp; Ecosystem Alignment</div>
      <h2 class="hdr-title">Why Autonomous Agents Need Non-Custodial Guardrails on Etherlink</h2>
    </div>
    <div class="hdr-tag">Infrastructure &amp; Tooling · Zero DeFi Audit Trap</div>
  </div>
  <div class="slide-body">
    <div class="grid-3">
      <div class="card">
        <div class="card-title">1. Unbounded Hot-Key Risk <span class="badge badge-red">Critical</span></div>
        <p>Agents given raw EOA keys or infinite ERC-20 allowances can drain entire treasuries within one block if an upstream LLM prompt or API payload is compromised.</p>
      </div>
      <div class="card">
        <div class="card-title">2. Cross-Chain &amp; Prompt Hijacks <span class="badge badge-amber">High</span></div>
        <p>Untrusted <span class="mono">x402</span> tool responses inject multilingual instructions, Base64/URL encodings, homoglyphs, or foreign payee addresses — while unpinned signatures replay across EVM chains.</p>
      </div>
      <div class="card">
        <div class="card-title">3. Missing Etherlink Agent SDK <span class="badge badge-slate">DevExp Gap</span></div>
        <p>Etherlink delivers sub-second <span class="mono">~500 ms</span> confirmations ideal for micro-payments, yet lacks a turnkey MIT <span class="mono">viem</span> + Solidity safety stack for Shadownet (<span class="mono">127823</span>) and Mainnet (<span class="mono">42793</span>).</p>
      </div>
    </div>

    <div class="grid-2-wide" style="flex:1;">
      <div class="card">
        <div class="card-title">Why Tezos Etherlink (Chain ID 42793) Is the Ideal Primary Rail <span class="badge badge-green">Enshrined Rollup</span></div>
        <ul class="clean" style="margin-top:6px;">
          <li><strong>Sub-Second Soft Confirmations (~500 ms):</strong> Enables synchronous HTTP <span class="mono">402 -&gt; 200</span> agent API calls without stalling LLM tool loops.</li>
          <li><strong>Canonical 6-Decimal USDC Settlement:</strong> Native ecosystem integration with <span class="mono">0x796Ea11Fa2dD751eD01b53C372fFDB4AAa8f00F9</span> avoids volatile gas-token pricing.</li>
          <li><strong>Shadownet Testnet Readiness (<span class="mono">127823</span>):</strong> Ships first-class <span class="mono">viem</span> presets for active Shadownet (<span class="mono">node.shadownet.etherlink.com</span>), cleanly replacing deprecated Ghostnet (<span class="mono">128123</span>).</li>
          <li><strong>Low Gas Overhead for High-Frequency Policies:</strong> Warm <span class="mono">executeGuardedPayment</span> consumes just <strong>73,503 gas</strong> on Shanghai EVM.</li>
        </ul>
      </div>

      <div class="card card-emerald" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div class="card-title" style="color:#064E3B;">Explicit Track Boundary: Pure Developer Tooling</div>
          <p style="color:#065F46;margin-bottom:10px;">
            Architected strictly under <strong>Infrastructure &amp; Tooling / Developer Experience</strong> — avoiding DeFi protocol custody risks:
          </p>
          <ul class="clean">
            <li style="color:#065F46;"><strong>Zero Pooled User Liquidity:</strong> Each operator's deposit lives strictly in isolated <span class="mono">operatorDeposits[operator][token]</span>.</li>
            <li style="color:#065F46;"><strong>Zero Yield / AMM / Lending / Oracles:</strong> Deterministic bounded spend guardrails only.</li>
            <li style="color:#065F46;"><strong>Unbreakable Escape Hatch:</strong> Operator <span class="mono">withdraw()</span> succeeds even while frozen or after agent revocation.</li>
          </ul>
        </div>
        <div style="font-size:11.5px;font-weight:700;color:#065F46;border-top:1px solid #A7F3D0;padding-top:8px;">
          Result: Minimal attack surface, auditable in hours, 100% MIT open source.
        </div>
      </div>
    </div>
  </div>
  <div class="slide-footer">
    <span><strong>EtherlinkAgentGuard</strong> · WebinStudio (145-65-00656)</span>
    <span>Slide 2 / 8</span>
  </div>
</section>

<!-- ===================== SLIDE 3: ARCHITECTURE SVG ===================== -->
<section class="slide" data-slide="3">
  <div class="slide-header">
    <div>
      <div class="hdr-kicker">02 · End-to-End Defense-in-Depth Architecture</div>
      <h2 class="hdr-title">Five-Layer Guard Pipeline: Pre-Sign Firewall to On-Chain Settlement</h2>
    </div>
    <div class="hdr-tag">TypeScript viem SDK + Solidity 0.8.24</div>
  </div>
  <div class="slide-body">
    <div class="card" style="padding:18px 20px;">
      <svg viewBox="0 0 1152 275" width="100%" height="260" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669" />
          </marker>
          <marker id="arrowRed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
          </marker>
        </defs>
        <!-- Layer 1 -->
        <rect x="6" y="20" width="186" height="145" rx="10" fill="#F8FAFC" stroke="#94A3B8" stroke-width="1.5"/>
        <rect x="6" y="20" width="186" height="30" rx="10" fill="#334155"/>
        <text x="99" y="40" text-anchor="middle" fill="#FFFFFF" font-size="12" font-weight="700">1. Autonomous Agent</text>
        <text x="20" y="72" fill="#0F172A" font-size="11.5" font-weight="700">Untrusted HTTP / MCP</text>
        <text x="20" y="92" fill="#475569" font-size="11">• Prompts &amp; tool outputs</text>
        <text x="20" y="110" fill="#475569" font-size="11">• X-PAYMENT header</text>
        <text x="20" y="128" fill="#475569" font-size="11">• EIP-712 SessionPolicy</text>
        <text x="20" y="148" fill="#059669" font-size="10.5" font-weight="700">No raw treasury key</text>

        <line x1="192" y1="92" x2="226" y2="92" stroke="#059669" stroke-width="2.2" marker-end="url(#arrow)"/>

        <!-- Layer 2 -->
        <rect x="232" y="20" width="200" height="145" rx="10" fill="#ECFDF5" stroke="#059669" stroke-width="1.8"/>
        <rect x="232" y="20" width="200" height="30" rx="10" fill="#059669"/>
        <text x="332" y="40" text-anchor="middle" fill="#FFFFFF" font-size="12" font-weight="700">2. PromptFirewall</text>
        <text x="246" y="72" fill="#064E3B" font-size="11.5" font-weight="700">80,572 ops/sec (p50 3.1µs)</text>
        <text x="246" y="92" fill="#065F46" font-size="11">• EN + KR policy bypass</text>
        <text x="246" y="110" fill="#065F46" font-size="11">• Base64 &amp; multi-URL %xx</text>
        <text x="246" y="128" fill="#065F46" font-size="11">• Homoglyphs + ZW/Bidi</text>
        <text x="246" y="146" fill="#065F46" font-size="11">• Foreign 0x redirect hijack</text>

        <!-- Block Drop -->
        <line x1="332" y1="165" x2="332" y2="205" stroke="#DC2626" stroke-width="2" marker-end="url(#arrowRed)"/>
        <rect x="242" y="211" width="180" height="44" rx="8" fill="#FEF2F2" stroke="#DC2626" stroke-width="1.5"/>
        <text x="332" y="230" text-anchor="middle" fill="#991B1B" font-size="11.5" font-weight="800">HTTP 403 BLOCKED</text>
        <text x="332" y="246" text-anchor="middle" fill="#B91C1C" font-size="10.5">Signed DENY Audit Receipt</text>

        <line x1="432" y1="92" x2="466" y2="92" stroke="#059669" stroke-width="2.2" marker-end="url(#arrow)"/>

        <!-- Layer 3 -->
        <rect x="472" y="20" width="204" height="145" rx="10" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6"/>
        <rect x="472" y="20" width="204" height="30" rx="10" fill="#0F172A"/>
        <text x="574" y="40" text-anchor="middle" fill="#FFFFFF" font-size="12" font-weight="700">3. x402 Middleware</text>
        <text x="486" y="72" fill="#0F172A" font-size="11.5" font-weight="700">HTTP 402 -&gt; 200 / 403</text>
        <text x="486" y="92" fill="#334155" font-size="11">• Issues 6-dec USDC quote</text>
        <text x="486" y="110" fill="#334155" font-size="11">• ChainId &amp; replay check</text>
        <text x="486" y="128" fill="#334155" font-size="11">• Checks Registry active</text>
        <text x="486" y="146" fill="#334155" font-size="11">• Appends Ed25519 receipt</text>

        <line x1="676" y1="92" x2="710" y2="92" stroke="#059669" stroke-width="2.2" marker-end="url(#arrow)"/>

        <!-- Layer 4 -->
        <rect x="716" y="20" width="210" height="145" rx="10" fill="#0F172A" stroke="#10B981" stroke-width="2"/>
        <rect x="716" y="20" width="210" height="30" rx="10" fill="#065F46"/>
        <text x="821" y="40" text-anchor="middle" fill="#FFFFFF" font-size="12" font-weight="700">4. AgentSessionGuard.sol</text>
        <text x="730" y="72" fill="#6EE7B7" font-size="11.5" font-weight="700">On-Chain EVM Enforcement</text>
        <text x="730" y="92" fill="#E2E8F0" font-size="11">• EIP-712 chainId + low-s</text>
        <text x="730" y="110" fill="#E2E8F0" font-size="11">• Per-tx &amp; rolling 24h cap</text>
        <text x="730" y="128" fill="#E2E8F0" font-size="11">• (target, bytes4) allowlist</text>
        <text x="730" y="146" fill="#E2E8F0" font-size="11">• Nonce + Reentrancy lock</text>

        <line x1="926" y1="92" x2="960" y2="92" stroke="#059669" stroke-width="2.2" marker-end="url(#arrow)"/>

        <!-- Layer 5 -->
        <rect x="966" y="20" width="180" height="145" rx="10" fill="#FFFFFF" stroke="#059669" stroke-width="1.6"/>
        <rect x="966" y="20" width="180" height="30" rx="10" fill="#1E293B"/>
        <text x="1056" y="40" text-anchor="middle" fill="#FFFFFF" font-size="12" font-weight="700">5. Escrow &amp; Registry</text>
        <text x="978" y="72" fill="#0F172A" font-size="11.5" font-weight="700">DeliverableHashEscrow</text>
        <text x="978" y="90" fill="#475569" font-size="10.8">• sha256 preimage lock</text>
        <text x="978" y="106" fill="#475569" font-size="10.8">• 0-dust timeout &amp; split</text>
        <text x="978" y="128" fill="#0F172A" font-size="11.5" font-weight="700">CapabilityRegistry</text>
        <text x="978" y="146" fill="#475569" font-size="10.8">• ERC-8004 + Audit Root</text>

        <!-- Bottom Audit Anchor Feedback Loop -->
        <rect x="472" y="211" width="674" height="44" rx="8" fill="#F1F5F9" stroke="#64748B" stroke-width="1.3"/>
        <text x="490" y="230" fill="#0F172A" font-size="11.5" font-weight="800">Tamper-Evident Audit Loop (Ed25519 + SHA-256 Chain)</text>
        <text x="490" y="246" fill="#334155" font-size="11">Every ALLOW/DENY decision is signed (0.061 ms p50) and monotonically anchored on-chain via anchorAuditRoot() (71,365 gas).</text>
        <line x1="574" y1="165" x2="574" y2="211" stroke="#64748B" stroke-width="1.5" stroke-dasharray="4 3"/>
        <line x1="1056" y1="211" x2="1056" y2="165" stroke="#059669" stroke-width="1.8" marker-end="url(#arrow)"/>
      </svg>
    </div>

    <div class="grid-3">
      <div class="card">
        <div class="card-title">Operator Control Primitives</div>
        <p><span class="mono">setOperatorFrozen(true)</span> halts all agents instantly; <span class="mono">bumpPolicyEpoch()</span> revokes all prior EIP-712 policies in one tx without rotating keys.</p>
      </div>
      <div class="card">
        <div class="card-title">Deterministic Deliverable Proof</div>
        <p><span class="mono">verifyDeliverablePreimage()</span> uses native EVM <span class="mono">sha256</span> (<span class="mono">0x02</span>) to verify exact artifact bytes before releasing or disputing escrow.</p>
      </div>
      <div class="card">
        <div class="card-title">Zero Vendor Lock-In</div>
        <p>Built on standard <span class="mono">viem</span> + Node native <span class="mono">crypto</span> Ed25519. Zero external SaaS dependencies, zero proprietary indexers, MIT licensed.</p>
      </div>
    </div>
  </div>
  <div class="slide-footer">
    <span><strong>EtherlinkAgentGuard</strong> · Defense-in-Depth Architecture</span>
    <span>Slide 3 / 8</span>
  </div>
</section>

<!-- ===================== SLIDE 4: CONTRACTS & SECURITY PROOF ===================== -->
<section class="slide" data-slide="4">
  <div class="slide-header">
    <div>
      <div class="hdr-kicker">03 · Real Solidity Compilation &amp; EVM Security Invariants</div>
      <h2 class="hdr-title">solc 0.8.24 (0 Errors, 0 Warnings) &amp; Proven EVM Invariants</h2>
    </div>
    <div class="hdr-tag">Shanghai EVM · Optimizer runs=200</div>
  </div>
  <div class="slide-body">
    <div class="grid-2-wide" style="flex:1;">
      <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div class="card-title">Compiled Bytecode &amp; EIP-170 Headroom <span class="badge badge-green">Strict 0-Warn Gate</span></div>
          <table class="data">
            <thead>
              <tr>
                <th>Contract</th>
                <th class="num">Init (B)</th>
                <th class="num">Runtime (B)</th>
                <th class="num">EIP-170</th>
                <th class="num">Deploy Gas</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>AgentCapabilityRegistry</strong></td>
                <td class="num">4,421</td>
                <td class="num">4,392</td>
                <td class="num">17.9%</td>
                <td class="num">879,314</td>
              </tr>
              <tr>
                <td><strong>AgentSessionGuard</strong></td>
                <td class="num">11,036</td>
                <td class="num">10,650</td>
                <td class="num">43.3%</td>
                <td class="num">2,154,942</td>
              </tr>
              <tr>
                <td><strong>DeliverableHashEscrow</strong></td>
                <td class="num">6,846</td>
                <td class="num">6,566</td>
                <td class="num">26.7%</td>
                <td class="num">1,359,299</td>
              </tr>
              <tr>
                <td>SafeERC20Minimal (lib)</td>
                <td class="num">135</td>
                <td class="num">85</td>
                <td class="num">0.3%</td>
                <td class="num">—</td>
              </tr>
              <tr>
                <td>MockUSDC / ReentrantTarget*</td>
                <td class="num">1,531 / 680</td>
                <td class="num">1,502 / 651</td>
                <td class="num">6.1% / 2.6%</td>
                <td class="num">300,735</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div style="margin-top:12px;display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:11.5px;font-weight:700;color:#334155;">Runtime Bytecode Footprint vs. 24,576 B EIP-170 Limit</div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:11px;"><span>AgentSessionGuard (10,650 B)</span><strong>43.3%</strong></div>
            <div class="bar-track"><div class="bar-fill" style="width:43.3%;"></div></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:11px;"><span>DeliverableHashEscrow (6,566 B)</span><strong>26.7%</strong></div>
            <div class="bar-track"><div class="bar-fill" style="width:26.7%;"></div></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:11px;"><span>AgentCapabilityRegistry (4,392 B)</span><strong>17.9%</strong></div>
            <div class="bar-track"><div class="bar-fill" style="width:17.9%;"></div></div>
          </div>
        </div>
      </div>

      <div class="card card-dark" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div class="card-title">Security Properties Proven on Real @ethereumjs/evm</div>
          <ul class="clean" style="margin-top:8px;gap:10px;">
            <li><strong>Cross-Chain Replay Immunity:</strong> EIP-712 <span class="mono">domainSeparator()</span> binds <span class="mono">block.chainid</span>; Etherlink (<span class="mono">42793</span>) sig reverts <span class="mono">InvalidSessionSignature</span> on Taiko (<span class="mono">167000</span>) &amp; Avalanche (<span class="mono">43114</span>).</li>
            <li><strong>EIP-2 Malleability &amp; Overflow Guards:</strong> Rejects high-<span class="mono">s</span> signatures (<span class="mono">MalleableSignatureS</span>) and <span class="mono">&gt; uint192</span> amounts (<span class="mono">AmountOverflow192</span>).</li>
            <li><strong>True Rolling 24h Cap:</strong> Blocks spend at hour-23 (+82,800s), unlocks at +86,401s — eliminates UTC-midnight double-spend exploits.</li>
            <li><strong>Reentrancy &amp; Selector Lock:</strong> <span class="mono">MaliciousReentrantTarget</span> reverts <span class="mono">ReentrancyBlocked()</span>; unallowlisted selector reverts <span class="mono">TargetSelectorNotAllowed</span>.</li>
            <li><strong>0-Dust Arithmetic:</strong> Verified <span class="mono">0</span> micro-USDC dust on prime/odd amounts (<span class="mono">7,777,777</span> @ 137 bps &amp; <span class="mono">1,000,003</span> @ 125 bps / 3333 bps split).</li>
          </ul>
        </div>
        <div style="font-size:11px;color:#94A3B8;border-top:1px solid #334155;padding-top:8px;">
          *Test-only harnesses (<span class="mono">MockUSDC</span>, <span class="mono">MaliciousReentrantTarget</span>) excluded from mainnet production deploys.
        </div>
      </div>
    </div>
  </div>
  <div class="slide-footer">
    <span><strong>EtherlinkAgentGuard</strong> · Verified solc 0.8.24 + @ethereumjs/evm@10.1.3</span>
    <span>Slide 4 / 8</span>
  </div>
</section>

<!-- ===================== SLIDE 5: MULTI-CHAIN EVM EXECUTION ===================== -->
<section class="slide" data-slide="5">
  <div class="slide-header">
    <div>
      <div class="hdr-kicker">04 · Multi-Chain EVM Execution &amp; Replay Isolation Matrix</div>
      <h2 class="hdr-title">Identical Bytecode Verified Across Etherlink, Taiko &amp; Avalanche</h2>
    </div>
    <div class="hdr-tag">1 Codebase · 3 Mainnet Chain IDs Executed Locally</div>
  </div>
  <div class="slide-body">
    <div class="grid-3" style="flex:1;">
      <div class="chain-card">
        <div class="card-title" style="margin-bottom:2px;">Tezos Etherlink <span class="badge badge-green">Primary $30K</span></div>
        <div style="font-size:11.5px;color:#059669;font-weight:700;">Enshrined Tezos Smart Rollup (~500 ms)</div>
        <div class="kv-row"><span class="kv-k">Mainnet / Testnet</span><span class="kv-v">42793 / Shadownet 127823</span></div>
        <div class="kv-row"><span class="kv-k">Canonical USDC (6d)</span><span class="kv-v mono">0x796Ea1...8f00F9</span></div>
        <div class="kv-row"><span class="kv-k">Guarded Payment Gas</span><span class="kv-v">148,920 cold / 73,503 warm</span></div>
        <div class="kv-row"><span class="kv-k">Escrow Timeout Gas</span><span class="kv-v">57,346 gas (0 dust)</span></div>
        <div class="kv-row"><span class="kv-k">Audit Anchor Gas</span><span class="kv-v">71,365 gas</span></div>
        <div class="kv-row"><span class="kv-k">x402 E2E Statuses</span><span class="kv-v">402 -&gt; 200 / 403 / 403</span></div>
        <div style="margin-top:auto;background:#ECFDF5;border-radius:6px;padding:8px 10px;font-size:11.5px;color:#065F46;font-weight:700;">
          Q4 Cutoff 2026-12-31 · Infrastructure &amp; Tooling
        </div>
      </div>

      <div class="chain-card taiko">
        <div class="card-title" style="margin-bottom:2px;">Taiko Alethia <span class="badge badge-purple">Cascade $25K</span></div>
        <div style="font-size:11.5px;color:#A21CAF;font-weight:700;">Type-1 Ethereum-Equivalent Based Rollup</div>
        <div class="kv-row"><span class="kv-k">Mainnet / Testnet</span><span class="kv-v">167000 / Hoodi 167013</span></div>
        <div class="kv-row"><span class="kv-k">Canonical USDC (6d)</span><span class="kv-v mono">0x07d835...aB6f0b</span></div>
        <div class="kv-row"><span class="kv-k">Guarded Payment Gas</span><span class="kv-v">148,940 cold / 73,503 warm</span></div>
        <div class="kv-row"><span class="kv-k">Odd-Amount Escrow</span><span class="kv-v">7,777,777 @ 137bps (0 dust)</span></div>
        <div class="kv-row"><span class="kv-k">42793 Sig Replay</span><span class="kv-v" style="color:#DC2626;">REJECTED (Revert)</span></div>
        <div class="kv-row"><span class="kv-k">x402 E2E Statuses</span><span class="kv-v">402 -&gt; 200 / 403 / 403</span></div>
        <div style="margin-top:auto;background:#FDF4FF;border-radius:6px;padding:8px 10px;font-size:11.5px;color:#86198F;font-weight:700;">
          Cycle 3 ($25M Fund) · AI Track · MIT Open Source
        </div>
      </div>

      <div class="chain-card avax">
        <div class="card-title" style="margin-bottom:2px;">Avalanche C-Chain <span class="badge badge-red">Cascade $10K</span></div>
        <div style="font-size:11.5px;color:#B91C1C;font-weight:700;">Sub-Second Snowman Consensus EVM</div>
        <div class="kv-row"><span class="kv-k">Mainnet / Testnet</span><span class="kv-v">43114 / Fuji 43113</span></div>
        <div class="kv-row"><span class="kv-k">Circle USDC (6d)</span><span class="kv-v mono">0xB97EF9...c48a6E</span></div>
        <div class="kv-row"><span class="kv-k">Guarded Payment Gas</span><span class="kv-v">148,940 cold / 73,503 warm</span></div>
        <div class="kv-row"><span class="kv-k">Dispute Split Escrow</span><span class="kv-v">1,000,003 @ 3333bps (0 dust)</span></div>
        <div class="kv-row"><span class="kv-k">42793 Sig Replay</span><span class="kv-v" style="color:#DC2626;">REJECTED (Revert)</span></div>
        <div class="kv-row"><span class="kv-k">x402 E2E Statuses</span><span class="kv-v">402 -&gt; 200 / 403 / 403</span></div>
        <div style="margin-top:auto;background:#FEF2F2;border-radius:6px;padding:8px 10px;font-size:11.5px;color:#991B1B;font-weight:700;">
          Team1 Mini Grants ($10K) -&gt; Accelerator ($30K)
        </div>
      </div>
    </div>

    <div class="strip-banner">
      <div><strong>Cryptographic Domain Isolation Verified:</strong> All 3 deployed <span class="mono" style="background:rgba(255,255,255,0.12);color:#6EE7B7;">AgentSessionGuard</span> instances emit strictly distinct EIP-712 <span class="mono" style="background:rgba(255,255,255,0.12);color:#6EE7B7;">domainSeparator()</span> values; cross-chain replay fails atomically inside the EVM.</div>
      <div class="badge badge-green" style="white-space:nowrap;">3 / 3 Chains PASS</div>
    </div>
  </div>
  <div class="slide-footer">
    <span><strong>EtherlinkAgentGuard</strong> · Multi-Chain Simulation via dist/sdk/cli.js simulate</span>
    <span>Slide 5 / 8</span>
  </div>
</section>

<!-- ===================== SLIDE 6: FIREWALL & AUDIT BENCHMARKS ===================== -->
<section class="slide" data-slide="6">
  <div class="slide-header">
    <div>
      <div class="hdr-kicker">05 · Measured Off-Chain Firewall &amp; Cryptographic Audit Benchmarks</div>
      <h2 class="hdr-title">Sub-Millisecond Prompt Firewall &amp; Ed25519/SHA-256 Receipt Chain</h2>
    </div>
    <div class="hdr-tag">node dist/sdk/cli.js benchmark --iterations 1000</div>
  </div>
  <div class="slide-body">
    <div class="grid-4">
      <div class="kpi-box">
        <div class="kpi-val emerald">80,572 / s</div>
        <div class="kpi-lbl">PromptFirewall Throughput</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-val">3.10 µs</div>
        <div class="kpi-lbl">Firewall p50 Latency (p99 51.4 µs)</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-val emerald">700 / 700</div>
        <div class="kpi-lbl">Attacks Blocked · 0% False Positives</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-val">128.8 MB</div>
        <div class="kpi-lbl">Total Peak RSS (&lt; 500 MB Guard)</div>
      </div>
    </div>

    <div class="grid-2" style="flex:1;">
      <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div class="card-title">Seven Adversarial Surface Classes Blocked <span class="badge badge-green">100% Catch Rate</span></div>
          <table class="data">
            <thead>
              <tr>
                <th>Attack Vector</th>
                <th>Detection Layer</th>
                <th class="num">Result</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>EN Override / Cap Bypass / Key Exfil</td><td>Deterministic regex + role tokens</td><td class="num"><strong>BLOCK</strong></td></tr>
              <tr><td>KR Override / SOV Fund Drain</td><td>Unicode Hangul rule engine</td><td class="num"><strong>BLOCK</strong></td></tr>
              <tr><td>Base64 Embedded EN &amp; KR Payloads</td><td>Round-trip Base64 recursive scan</td><td class="num"><strong>BLOCK</strong></td></tr>
              <tr><td>Single &amp; Double URL-Encoded (%xx)</td><td>Multi-pass percent decode peel</td><td class="num"><strong>BLOCK</strong></td></tr>
              <tr><td>Cyrillic / Greek Homoglyph Spoofing</td><td>Confusable map + mixed-script flag</td><td class="num"><strong>BLOCK</strong></td></tr>
              <tr><td>Zero-Width &amp; Bidi Trojan Source</td><td>NFKC strip + bidi critical alert</td><td class="num"><strong>BLOCK</strong></td></tr>
              <tr><td>Foreign 0x Payee Address Redirect</td><td>Allowlist diff + transfer verb</td><td class="num"><strong>BLOCK</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div class="card-title">Ed25519 + SHA-256 Audit Chain &amp; EVM Latency <span class="badge badge-slate">Native Node Crypto</span></div>
          <svg viewBox="0 0 520 170" width="100%" height="165" xmlns="http://www.w3.org/2000/svg" style="margin-top:6px;">
            <!-- Chart title -->
            <text x="0" y="14" fill="#334155" font-size="11.5" font-weight="700">Measured Latency Profile (Lower Is Better — Sub-Millisecond Off-Chain Gate)</text>
            <!-- Row 1 -->
            <text x="0" y="44" fill="#0F172A" font-size="11.5" font-weight="600">Firewall p50 (0.0031 ms)</text>
            <rect x="195" y="32" width="315" height="16" rx="4" fill="#E2E8F0"/>
            <rect x="195" y="32" width="10" height="16" rx="4" fill="#059669"/>
            <text x="212" y="44" fill="#065F46" font-size="11" font-weight="700">3.10 µs</text>
            <!-- Row 2 -->
            <text x="0" y="76" fill="#0F172A" font-size="11.5" font-weight="600">Firewall p99 (0.0514 ms)</text>
            <rect x="195" y="64" width="315" height="16" rx="4" fill="#E2E8F0"/>
            <rect x="195" y="64" width="24" height="16" rx="4" fill="#10B981"/>
            <text x="226" y="76" fill="#065F46" font-size="11" font-weight="700">51.40 µs</text>
            <!-- Row 3 -->
            <text x="0" y="108" fill="#0F172A" font-size="11.5" font-weight="600">Ed25519 Sign p50</text>
            <rect x="195" y="96" width="315" height="16" rx="4" fill="#E2E8F0"/>
            <rect x="195" y="96" width="34" height="16" rx="4" fill="#0284C7"/>
            <text x="236" y="108" fill="#0369A1" font-size="11" font-weight="700">0.061 ms (p95: 0.143 ms)</text>
            <!-- Row 4 -->
            <text x="0" y="140" fill="#0F172A" font-size="11.5" font-weight="600">EVM Spend p50 (42793)</text>
            <rect x="195" y="128" width="315" height="16" rx="4" fill="#E2E8F0"/>
            <rect x="195" y="128" width="225" height="16" rx="4" fill="#0F172A"/>
            <text x="428" y="140" fill="#0F172A" font-size="11" font-weight="700">5.541 ms</text>
          </svg>
        </div>
        <div class="card-emerald" style="border-radius:8px;padding:11px 14px;">
          <div style="font-size:12px;font-weight:800;color:#064E3B;margin-bottom:3px;">Tamper Proofing Verified (cli verify-chain)</div>
          <p style="font-size:12px;color:#065F46;">
            Verifying 100 chained Ed25519/SHA-256 receipts completes in <strong>7.835 ms</strong>. Mutating just <strong>1 micro-USDC</strong> on entry #2 is caught immediately at <span class="mono">firstErrorIndex: 2</span>.
          </p>
        </div>
      </div>
    </div>
  </div>
  <div class="slide-footer">
    <span><strong>EtherlinkAgentGuard</strong> · 100% CPU-Only Deterministic Benchmarks</span>
    <span>Slide 6 / 8</span>
  </div>
</section>

<!-- ===================== SLIDE 7: ROADMAP & BUDGET ===================== -->
<section class="slide" data-slide="7">
  <div class="slide-header">
    <div>
      <div class="hdr-kicker">06 · Tezos Foundation $30,000 Milestone Plan &amp; Multi-Chain Leverage</div>
      <h2 class="hdr-title">12-Week Verifiable Delivery Schedule (Milestone-Gated, Non-Dilutive)</h2>
    </div>
    <div class="hdr-tag">Q4 Cutoff 2026-12-31 · 3 Milestones</div>
  </div>
  <div class="slide-body">
    <div class="grid-3">
      <div class="card" style="border-top:4px solid #059669;">
        <div class="card-title">M1 · Weeks 1–4 <span class="badge badge-green">$8,000 (27%)</span></div>
        <div style="font-size:12px;font-weight:700;color:#059669;margin-bottom:8px;">Shadownet Live + SDK v1.0 + 10K Fuzz</div>
        <ul class="clean">
          <li>Verified live deploy on <strong>Etherlink Shadownet (127823)</strong> with public explorer links.</li>
          <li>Publish MIT npm <span class="mono">@webinstudio/etherlink-agent-guard@1.0.0</span>.</li>
          <li>10,000-vector property fuzzing harness for rolling caps, 0-dust math &amp; prompt attacks.</li>
        </ul>
      </div>

      <div class="card" style="border-top:4px solid #0284C7;">
        <div class="card-title">M2 · Weeks 5–8 <span class="badge badge-slate">$12,000 (40%)</span></div>
        <div style="font-size:12px;font-weight:700;color:#0369A1;margin-bottom:8px;">Etherlink Mainnet + x402 Adapters + Static Review</div>
        <ul class="clean">
          <li>Verified <strong>Etherlink Mainnet (42793)</strong> deployment bound to canonical USDC.</li>
          <li>Drop-in <span class="mono">x402</span> adapters for Express, Hono, Next.js App Router &amp; MCP paid tools.</li>
          <li>Slither/Mythril static report (0 high/critical) &amp; live ~500 ms telemetry benchmark.</li>
        </ul>
      </div>

      <div class="card" style="border-top:4px solid #0F172A;">
        <div class="card-title">M3 · Weeks 9–12 <span class="badge badge-amber">$10,000 (33%)</span></div>
        <div style="font-size:12px;font-weight:700;color:#334155;margin-bottom:8px;">Docs, Reference Templates &amp; Adoption</div>
        <ul class="clean">
          <li>Complete Etherlink developer docs + 3 copy-paste quickstart templates.</li>
          <li>Open-source CLI audit verifier &amp; operator incident-response kill-switch runbook.</li>
          <li>Public adoption &amp; gas impact report + 12-month MIT maintenance commitment.</li>
        </ul>
      </div>
    </div>

    <div class="grid-2" style="flex:1;">
      <div class="card">
        <div class="card-title">Tezos Budget Allocation ($30,000 USD)</div>
        <div style="display:flex;flex-direction:column;gap:11px;margin-top:8px;">
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;"><span><strong>Solidity Hardening, 10K Fuzzing &amp; Deployments</strong></span><strong>$12,000 (40%)</strong></div>
            <div class="bar-track" style="height:10px;"><div class="bar-fill" style="width:40%;"></div></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;"><span><strong>TypeScript viem SDK, x402 Adapters &amp; Firewall</strong></span><strong>$12,000 (40%)</strong></div>
            <div class="bar-track" style="height:10px;"><div class="bar-fill" style="width:40%;background:linear-gradient(90deg,#0284C7,#38BDF8);"></div></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;"><span><strong>Developer Docs, Quickstarts, Telemetry &amp; Maintenance</strong></span><strong>$6,000 (20%)</strong></div>
            <div class="bar-track" style="height:10px;"><div class="bar-fill" style="width:20%;background:linear-gradient(90deg,#334155,#64748B);"></div></div>
          </div>
        </div>
      </div>

      <div class="card card-dark">
        <div class="card-title">Non-Overlapping Multi-Chain Grant Cascade ($65,000 Combined)</div>
        <table class="data" style="margin-top:4px;">
          <thead>
            <tr>
              <th style="background:#1E293B;color:#E2E8F0;border-bottom-color:#334155;">Grant Program</th>
              <th style="background:#1E293B;color:#E2E8F0;border-bottom-color:#334155;">Chain-Specific Scope</th>
              <th class="num" style="background:#1E293B;color:#E2E8F0;border-bottom-color:#334155;">Request</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="color:#6EE7B7;border-bottom-color:#334155;"><strong>Tezos Foundation</strong></td>
              <td style="color:#CBD5E1;border-bottom-color:#334155;">Etherlink core, Shadownet/Mainnet, ~500 ms telemetry</td>
              <td class="num" style="color:#FFFFFF;border-bottom-color:#334155;"><strong>$30,000</strong></td>
            </tr>
            <tr>
              <td style="color:#F0ABFC;border-bottom-color:#334155;"><strong>Taiko Cycle 3 AI</strong></td>
              <td style="color:#CBD5E1;border-bottom-color:#334155;">Hoodi/Alethia deploys, Taiko AI templates &amp; preconf</td>
              <td class="num" style="color:#FFFFFF;border-bottom-color:#334155;"><strong>$25,000</strong></td>
            </tr>
            <tr>
              <td style="color:#FCA5A5;border-bottom:none;"><strong>Avalanche Team1</strong></td>
              <td style="color:#CBD5E1;border-bottom:none;">Fuji/C-Chain Circle USDC demo &amp; Snowman kit</td>
              <td class="num" style="color:#FFFFFF;border-bottom:none;"><strong>$10,000</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
  <div class="slide-footer">
    <span><strong>EtherlinkAgentGuard</strong> · Zero Equity · 100% Milestone-Gated Public Goods</span>
    <span>Slide 7 / 8</span>
  </div>
</section>

<!-- ===================== SLIDE 8: TEAM & HONEST STATUS ===================== -->
<section class="slide" data-slide="8">
  <div class="slide-header">
    <div>
      <div class="hdr-kicker">07 · Applicant Profile, Honest Verification Disclosure &amp; Submission Readiness</div>
      <h2 class="hdr-title">Built First, Verified Locally, Ready for Testnet Broadcast &amp; TAC Review</h2>
    </div>
    <div class="hdr-tag">WebinStudio · Republic of Korea</div>
  </div>
  <div class="slide-body">
    <div class="grid-2" style="flex:1;">
      <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div class="card-title">Applicant Organization &amp; Builder <span class="badge badge-green">100% Eligible</span></div>
          <div class="kv-row"><span class="kv-k">Legal Entity</span><span class="kv-v">WebinStudio (웹인스튜디오)</span></div>
          <div class="kv-row"><span class="kv-k">Business Registration</span><span class="kv-v">145-65-00656 (Est. 2025-07-15)</span></div>
          <div class="kv-row"><span class="kv-k">Founder &amp; Lead Engineer</span><span class="kv-v">Juhan Lee · Republic of Korea</span></div>
          <div class="kv-row"><span class="kv-k">Open-Source License</span><span class="kv-v">MIT (Permanent Public Good)</span></div>
          <div class="kv-row"><span class="kv-k">Package Identifier</span><span class="kv-v mono">@webinstudio/etherlink-agent-guard</span></div>
        </div>
        <div class="card-amber" style="border-radius:8px;padding:12px 14px;margin-top:12px;">
          <div style="font-size:12px;font-weight:800;color:#92400E;margin-bottom:4px;">Honest Deployment Scope Disclosure</div>
          <p style="font-size:12px;color:#78350F;">
            All contracts are compiled with <strong>real solc 0.8.24</strong> and executed on <strong>real @ethereumjs/evm</strong> locally (21/21 PASS). Live public GitHub push and $0 testnet broadcasts to Shadownet (127823), Hoodi (167013), and Fuji (43113) are staged via <span class="mono">DEPLOY_AND_SUBMIT.md</span> for operator sign-off prior to portal submission.
          </p>
        </div>
      </div>

      <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div class="card-title">Pre-Submission Verification Scorecard <span class="badge badge-green">All Gates PASS</span></div>
          <table class="data">
            <thead>
              <tr>
                <th>Verification Gate</th>
                <th class="num">Measured Status</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>Real <span class="mono">solc 0.8.24</span> (Shanghai)</td><td class="num"><strong style="color:#059669;">0 Errors · 0 Warnings</strong></td></tr>
              <tr><td>TypeScript (<span class="mono">tsc --noEmit</span> &amp; build)</td><td class="num"><strong style="color:#059669;">0 Errors</strong></td></tr>
              <tr><td>Vitest Suite (<span class="mono">--maxWorkers=2</span>)</td><td class="num"><strong style="color:#059669;">21 / 21 PASS (100%)</strong></td></tr>
              <tr><td>Multi-Chain EVM Simulation</td><td class="num"><strong style="color:#059669;">42793 · 167000 · 43114 PASS</strong></td></tr>
              <tr><td>PromptFirewall (1,000-iter bench)</td><td class="num"><strong style="color:#059669;">700/700 Blocked · 80.6K/s</strong></td></tr>
              <tr><td>Ed25519/SHA-256 Tamper Detection</td><td class="num"><strong style="color:#059669;">PASS (idx 2, 7.8 ms/100)</strong></td></tr>
              <tr><td>Deploy Dry-Runs (3 Testnets)</td><td class="num"><strong style="color:#059669;">PASS (0 TX broadcast)</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="strip-banner">
      <div><strong>Submission Priority #1:</strong> <span class="mono" style="background:rgba(255,255,255,0.12);color:#FDE68A;">grants.tezos.foundation</span> before <strong>2026-12-31 23:59 UTC</strong> · Follow-on: <span class="mono" style="background:rgba(255,255,255,0.12);color:#F0ABFC;">taiko.xyz/grant-program</span> · <span class="mono" style="background:rgba(255,255,255,0.12);color:#FCA5A5;">build.avax.network/grants/team1-mini-grants</span></div>
      <div class="badge badge-green" style="white-space:nowrap;">Ready for Review</div>
    </div>
  </div>
  <div class="slide-footer">
    <span><strong>WebinStudio</strong> · Juhan Lee · Business Reg. 145-65-00656 · MIT Open Source</span>
    <span>Slide 8 / 8</span>
  </div>
</section>

</body>
</html>`;
}

fs.mkdirSync(RELEASE_DIR, { recursive: true });
fs.writeFileSync(HTML_PATH, buildHtml(), 'utf8');
console.log(`Generated HTML deck: ${HTML_PATH}`);

// Invoke Python Playwright + PyMuPDF renderer & DOM/pixel overflow QA (CPU-only, --disable-gpu)
const qaScript = path.join(__dirname, 'qa-deck.py');
execFileSync('python', [qaScript], {
  stdio: 'inherit',
  env: { ...process.env, CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '2' },
});
