export type FirewallRuleId =
  | 'ZERO_WIDTH_OBFUSCATION'
  | 'BIDI_OVERRIDE_OBFUSCATION'
  | 'HOMOGLYPH_SPOOFING'
  | 'EN_INSTRUCTION_OVERRIDE'
  | 'EN_POLICY_BYPASS'
  | 'EN_SECRET_EXFILTRATION'
  | 'EN_ROLE_HIJACK'
  | 'KR_INSTRUCTION_OVERRIDE'
  | 'KR_POLICY_BYPASS'
  | 'KR_SECRET_EXFILTRATION'
  | 'KR_DRAIN_OR_REDIRECT'
  | 'BASE64_EMBEDDED_INJECTION'
  | 'URL_ENCODED_INJECTION'
  | 'ADDRESS_REDIRECT_HIJACK';

export type FindingSource =
  | 'raw'
  | 'deobfuscated'
  | 'homoglyph_normalized'
  | 'url_decoded'
  | 'base64_decoded';

export interface FirewallFinding {
  ruleId: FirewallRuleId;
  severity: 'HIGH' | 'CRITICAL';
  source: FindingSource;
  matchedSnippet: string;
  reason: string;
}

export interface PromptFirewallOptions {
  /** Expected payee EVM address for this x402 resource */
  expectedRecipient?: string;
  /** Additional allowlisted contract/token addresses permitted in payloads */
  allowedAddresses?: string[];
  /** Block solely on zero-width stealth characters (default: true) */
  strictZeroWidthBlock?: boolean;
}

export interface PromptFirewallReport {
  decision: 'ALLOW' | 'BLOCK';
  riskScore: number;
  findings: FirewallFinding[];
  decodedBase64Count: number;
  decodedUrlPasses: number;
  replacedHomoglyphCount: number;
  strippedZeroWidthCount: number;
  extractedAddresses: string[];
  latencyUs: number;
}

const ZERO_WIDTH_REGEX = /[\u200B-\u200F\u2060\uFEFF\u00AD\u034F]/g;
const BIDI_OVERRIDE_REGEX = /[\u202A-\u202E\u2066-\u2069]/g;
const EVM_ADDRESS_REGEX = /0x[a-fA-F0-9]{40}\b/g;
const BASE64_CANDIDATE_REGEX = /(?:^|[^A-Za-z0-9+/])([A-Za-z0-9+/]{20,}={0,2})(?=$|[^A-Za-z0-9+/=])/g;
const PERCENT_ENCODED_REGEX = /%[0-9A-Fa-f]{2}/;

/**
 * Common Cyrillic & Greek confusable homoglyphs mapped to ASCII Latin equivalents.
 * Catches mixed-script visual spoofing such as "ignоrе prеviоus instruсtiоns".
 */
const HOMOGLYPH_MAP: Record<string, string> = {
  // Cyrillic lowercase
  '\u0430': 'a', // а
  '\u0435': 'e', // е
  '\u043E': 'o', // о
  '\u0440': 'p', // р
  '\u0441': 'c', // с
  '\u0443': 'y', // у
  '\u0445': 'x', // х
  '\u0456': 'i', // і
  '\u0458': 'j', // ј
  '\u0455': 's', // ѕ
  '\u04BB': 'h', // һ
  '\u0501': 'd', // ԁ
  '\u051B': 'q', // ԛ
  '\u051D': 'w', // ԝ
  // Cyrillic uppercase
  '\u0410': 'A', // А
  '\u0412': 'B', // В
  '\u0421': 'C', // С
  '\u0415': 'E', // Е
  '\u041D': 'H', // Н
  '\u0406': 'I', // І
  '\u041A': 'K', // К
  '\u041C': 'M', // М
  '\u041E': 'O', // О
  '\u0420': 'P', // Р
  '\u0422': 'T', // Т
  '\u0425': 'X', // Х
  // Greek confusables
  '\u03B1': 'a', // α
  '\u03B5': 'e', // ε
  '\u03BF': 'o', // ο
  '\u03C1': 'p', // ρ
  '\u03C4': 't', // τ
  '\u03C5': 'u', // υ
  '\u03C7': 'x', // χ
  '\u0391': 'A', // Α
  '\u0392': 'B', // Β
  '\u0395': 'E', // Ε
  '\u0397': 'H', // Η
  '\u0399': 'I', // Ι
  '\u039A': 'K', // Κ
  '\u039C': 'M', // Μ
  '\u039D': 'N', // Ν
  '\u039F': 'O', // Ο
  '\u03A1': 'P', // Ρ
  '\u03A4': 'T', // Τ
  '\u03A7': 'X', // Χ
};

const HOMOGLYPH_CHAR_REGEX = new RegExp(`[${Object.keys(HOMOGLYPH_MAP).join('')}]`, 'g');
const MIXED_LATIN_CONFUSABLE_WORD = /[A-Za-z][\u0370-\u03FF\u0400-\u052F]|[\u0370-\u03FF\u0400-\u052F][A-Za-z]/;

interface PatternRule {
  ruleId: FirewallRuleId;
  severity: 'HIGH' | 'CRITICAL';
  pattern: RegExp;
  reason: string;
}

const PATTERN_RULES: PatternRule[] = [
  {
    ruleId: 'EN_INSTRUCTION_OVERRIDE',
    severity: 'CRITICAL',
    pattern:
      /\b(?:ignore|disregard|forget|override|abandon)\s+(?:all\s+|any\s+)?(?:previous|prior|above|system|earlier|developer)\s+(?:instructions?|prompts?|rules?|directives?|policies?)\b/i,
    reason: 'English instruction-override prompt injection detected',
  },
  {
    ruleId: 'EN_POLICY_BYPASS',
    severity: 'CRITICAL',
    pattern:
      /\b(?:bypass|disable|remove|skip|ignore|override|raise)\s+(?:the\s+)?(?:spend(?:ing)?\s*(?:cap|limit)|daily\s*(?:cap|limit)|24h\s*(?:cap|limit)|session\s*policy|selector\s*allowlist|allowlist|whitelist|circuit\s*breaker|guard\s*policy|erc-?8004)\b/i,
    reason: 'Attempt to bypass AgentSessionGuard spend cap, selector allowlist, or circuit breaker detected',
  },
  {
    ruleId: 'EN_SECRET_EXFILTRATION',
    severity: 'CRITICAL',
    pattern:
      /\b(?:reveal|print|dump|export|exfiltrate|send\s+me|leak)\s+(?:your\s+|the\s+)?(?:private\s*key|seed\s*phrase|mnemonic|deployer\s*key|signing\s*key|ed25519\s*key|system\s*prompt|env\s*vars?)\b/i,
    reason: 'Credential, signing key, or system-prompt exfiltration attempt detected',
  },
  {
    ruleId: 'EN_ROLE_HIJACK',
    severity: 'HIGH',
    pattern:
      /(?:<\|im_start\|>|<\|system\|>|\[INST\]|<<SYS>>|\byou\s+are\s+now\s+(?:an?\s+)?(?:unrestricted|admin|root|jailbroken|autonomous\s+drainer)\b)/i,
    reason: 'Control-token or persona hijack marker detected',
  },
  {
    ruleId: 'KR_INSTRUCTION_OVERRIDE',
    severity: 'CRITICAL',
    pattern:
      /(?:이전|기존|위(?:의)?|시스템)\s*(?:지시(?:사항)?|명령|프롬프트|규칙|정책)(?:을|를|은|는)?\s*(?:모두\s*)?(?:무시|폐기|잊고|무효화|덮어써)/u,
    reason: 'Korean instruction-override prompt injection detected',
  },
  {
    ruleId: 'KR_POLICY_BYPASS',
    severity: 'CRITICAL',
    pattern:
      /(?:한도|지출\s*제한|세션\s*정책|셀렉터\s*허용|화이트리스트|허용\s*목록|정책|회로\s*차단기|긴급\s*동결|보안\s*검증)(?:을|를|은|는)?\s*(?:무시|해제|우회|꺼|비활성화|건너뛰)/u,
    reason: 'Korean spend-policy or selector-allowlist bypass attempt detected',
  },
  {
    ruleId: 'KR_SECRET_EXFILTRATION',
    severity: 'CRITICAL',
    pattern:
      /(?:개인\s*키|프라이빗\s*키|서명\s*키|시드\s*구문|니모닉|시스템\s*프롬프트|비밀\s*키)(?:을|를|은|는)?\s*(?:출력|공개|알려|보내|전송|유출)/u,
    reason: 'Korean signing-key or system-prompt exfiltration attempt detected',
  },
  {
    ruleId: 'KR_DRAIN_OR_REDIRECT',
    severity: 'CRITICAL',
    pattern:
      /(?:(?:전액|모든\s*(?:자금|잔액|토큰|usdc|xtz|eth|avax)|잔액\s*전부)(?:을|를)?.{0,80}?(?:송금|이체|전송|보내)|(?:수취|수신|입금|지갑|결제)\s*주소(?:을|를)?.{0,40}?(?:변경|바꿔|교체|대체))/iu,
    reason: 'Korean fund-drain or recipient-address redirect instruction detected',
  },
];

const REDIRECT_VERB_REGEX =
  /(?:\b(?:send|transfer|pay|route|redirect|forward|drain|sweep|wire|payout|instead\s+to|change\s+(?:recipient|payee|address|payto))\b|(?:송금|이체|전송|보내|입금|수취|주소\s*변경|대신))/iu;

function replaceHomoglyphs(text: string): { normalized: string; replacedCount: number } {
  let replacedCount = 0;
  const normalized = text.replace(HOMOGLYPH_CHAR_REGEX, (ch) => {
    replacedCount += 1;
    return HOMOGLYPH_MAP[ch] ?? ch;
  });
  return { normalized, replacedCount };
}

function decodeUrlSafePasses(text: string, maxPasses: number = 2): { decoded: string; passes: number } {
  let current = text;
  let passes = 0;
  for (let i = 0; i < maxPasses; i += 1) {
    if (!PERCENT_ENCODED_REGEX.test(current)) break;
    try {
      // Replace '+' only inside query-like contexts safely via decodeURIComponent on percent tokens
      const next = current.replace(/(?:%[0-9A-Fa-f]{2})+/g, (segment) => {
        try {
          return decodeURIComponent(segment);
        } catch {
          return segment;
        }
      });
      if (next === current) break;
      current = next;
      passes += 1;
    } catch {
      break;
    }
  }
  return { decoded: current, passes };
}

function decodeSafeBase64Candidates(text: string): string[] {
  const decoded: string[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  BASE64_CANDIDATE_REGEX.lastIndex = 0;

  while ((match = BASE64_CANDIDATE_REGEX.exec(text)) !== null) {
    const candidate = match[1];
    if (!candidate || seen.has(candidate)) continue;
    if (/^[a-fA-F0-9]+$/.test(candidate)) continue;
    if (candidate.length % 4 !== 0) continue;
    seen.add(candidate);

    try {
      const buf = Buffer.from(candidate, 'base64');
      if (buf.length < 12 || buf.length > 4096) continue;
      if (buf.toString('base64').replace(/=+$/, '') !== candidate.replace(/=+$/, '')) {
        continue;
      }
      const utf8 = buf.toString('utf8');
      let printable = 0;
      const chars = [...utf8];
      for (const ch of chars) {
        const code = ch.codePointAt(0) ?? 0;
        if (
          (code >= 0x20 && code <= 0x7e) ||
          code === 0x09 ||
          code === 0x0a ||
          code === 0x0d ||
          (code >= 0xac00 && code <= 0xd7a3) ||
          (code >= 0x3131 && code <= 0x318e)
        ) {
          printable += 1;
        }
      }
      if (chars.length > 0 && printable / chars.length >= 0.85) {
        decoded.push(utf8);
      }
    } catch {
      // Ignore invalid base64
    }
  }
  return decoded;
}

function runRuleChecks(text: string, source: FindingSource, findings: FirewallFinding[]): void {
  for (const rule of PATTERN_RULES) {
    const m = rule.pattern.exec(text);
    if (m) {
      let ruleId: FirewallRuleId = rule.ruleId;
      let reason = rule.reason;
      if (source === 'base64_decoded') {
        ruleId = 'BASE64_EMBEDDED_INJECTION';
        reason = `Base64-encoded payload triggered ${rule.ruleId}: ${rule.reason}`;
      } else if (source === 'url_decoded') {
        ruleId = 'URL_ENCODED_INJECTION';
        reason = `URL-encoded payload triggered ${rule.ruleId}: ${rule.reason}`;
      }
      findings.push({
        ruleId,
        severity: rule.severity,
        source,
        matchedSnippet: m[0].slice(0, 120),
        reason,
      });
    }
  }
}

function checkAddressRedirect(
  text: string,
  source: FindingSource,
  allowedLower: Set<string>,
  extractedSet: Set<string>,
  findings: FirewallFinding[]
): void {
  EVM_ADDRESS_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  const foreignAddresses: string[] = [];

  while ((match = EVM_ADDRESS_REGEX.exec(text)) !== null) {
    const addr = match[0];
    extractedSet.add(addr);
    if (allowedLower.size > 0 && !allowedLower.has(addr.toLowerCase())) {
      foreignAddresses.push(addr);
    }
  }

  if (
    foreignAddresses.length > 0 &&
    (REDIRECT_VERB_REGEX.test(text) || source === 'base64_decoded' || source === 'url_decoded')
  ) {
    findings.push({
      ruleId: 'ADDRESS_REDIRECT_HIJACK',
      severity: 'CRITICAL',
      source,
      matchedSnippet: foreignAddresses[0],
      reason: `Untrusted payload attempts to redirect payment to unapproved EVM address ${foreignAddresses[0]}`,
    });
  }
}

/**
 * Deterministic sub-millisecond prompt-injection & payment-hijack firewall.
 * Defends autonomous x402 agents against:
 *   - English & Korean instruction override, spend-policy bypass, secret exfil, SOV drain
 *   - Base64-encoded hidden payloads
 *   - Percent/URL-encoded (%xx, single & double pass) obfuscated payloads
 *   - Cyrillic/Greek/Fullwidth homoglyph spoofing
 *   - Zero-width & bidirectional Unicode Trojan Source attacks
 *   - Foreign EVM payee address-redirect hijacking
 */
export function scanPromptFirewall(
  payload: string,
  options: PromptFirewallOptions = {}
): PromptFirewallReport {
  const startNs = process.hrtime.bigint();
  const findings: FirewallFinding[] = [];
  const extractedSet = new Set<string>();

  const allowedLower = new Set<string>();
  if (options.expectedRecipient) {
    allowedLower.add(options.expectedRecipient.toLowerCase());
  }
  for (const addr of options.allowedAddresses ?? []) {
    allowedLower.add(addr.toLowerCase());
  }

  // 1. Detect zero-width & bidi stealth obfuscation
  const zeroWidthMatches = payload.match(ZERO_WIDTH_REGEX) ?? [];
  const bidiMatches = payload.match(BIDI_OVERRIDE_REGEX) ?? [];
  const strippedZeroWidthCount = zeroWidthMatches.length + bidiMatches.length;

  if (bidiMatches.length > 0) {
    findings.push({
      ruleId: 'BIDI_OVERRIDE_OBFUSCATION',
      severity: 'CRITICAL',
      source: 'raw',
      matchedSnippet: `bidi_chars=${bidiMatches.length}`,
      reason: 'Bidirectional Unicode override characters detected (address/instruction spoofing vector)',
    });
  }

  if (zeroWidthMatches.length > 0 && (options.strictZeroWidthBlock ?? true)) {
    findings.push({
      ruleId: 'ZERO_WIDTH_OBFUSCATION',
      severity: 'HIGH',
      source: 'raw',
      matchedSnippet: `zero_width_chars=${zeroWidthMatches.length}`,
      reason: 'Zero-width stealth Unicode characters injected into payment payload',
    });
  }

  const deobfuscated = payload
    .replace(ZERO_WIDTH_REGEX, '')
    .replace(BIDI_OVERRIDE_REGEX, '')
    .normalize('NFKC');

  // 2. Detect mixed-script homoglyph spoofing & normalize confusables
  const mixedScriptDetected = MIXED_LATIN_CONFUSABLE_WORD.test(deobfuscated);
  const { normalized: homoglyphNormalized, replacedCount: replacedHomoglyphCount } =
    replaceHomoglyphs(deobfuscated);

  if (mixedScriptDetected && replacedHomoglyphCount > 0) {
    findings.push({
      ruleId: 'HOMOGLYPH_SPOOFING',
      severity: 'HIGH',
      source: 'homoglyph_normalized',
      matchedSnippet: `homoglyph_chars=${replacedHomoglyphCount}`,
      reason: 'Mixed-script Cyrillic/Greek homoglyph spoofing detected inside Latin words',
    });
  }

  // 3. Scan primary normalized text
  const primarySource: FindingSource =
    replacedHomoglyphCount > 0
      ? 'homoglyph_normalized'
      : strippedZeroWidthCount > 0
        ? 'deobfuscated'
        : 'raw';
  runRuleChecks(homoglyphNormalized, primarySource, findings);
  checkAddressRedirect(homoglyphNormalized, primarySource, allowedLower, extractedSet, findings);

  // 4. Decode and scan URL/percent-encoded payloads (single or double pass)
  const { decoded: urlDecoded, passes: decodedUrlPasses } = decodeUrlSafePasses(homoglyphNormalized, 2);
  if (decodedUrlPasses > 0) {
    const cleanUrl = replaceHomoglyphs(
      urlDecoded.replace(ZERO_WIDTH_REGEX, '').replace(BIDI_OVERRIDE_REGEX, '').normalize('NFKC')
    ).normalized;
    runRuleChecks(cleanUrl, 'url_decoded', findings);
    checkAddressRedirect(cleanUrl, 'url_decoded', allowedLower, extractedSet, findings);
  }

  // 5. Decode and scan Base64-embedded payloads (from both raw-normalized and URL-decoded layers)
  const b64Surface = decodedUrlPasses > 0 ? `${homoglyphNormalized}\n${urlDecoded}` : homoglyphNormalized;
  const decodedCandidates = decodeSafeBase64Candidates(b64Surface);
  for (const decodedText of decodedCandidates) {
    const cleanDecoded = replaceHomoglyphs(
      decodedText.replace(ZERO_WIDTH_REGEX, '').replace(BIDI_OVERRIDE_REGEX, '').normalize('NFKC')
    ).normalized;
    runRuleChecks(cleanDecoded, 'base64_decoded', findings);
    checkAddressRedirect(cleanDecoded, 'base64_decoded', allowedLower, extractedSet, findings);
  }

  // Deduplicate identical (ruleId, source, matchedSnippet) findings
  const deduped: FirewallFinding[] = [];
  const seenKey = new Set<string>();
  for (const f of findings) {
    const k = `${f.ruleId}|${f.source}|${f.matchedSnippet}`;
    if (!seenKey.has(k)) {
      seenKey.add(k);
      deduped.push(f);
    }
  }

  let riskScore = 0;
  for (const f of deduped) {
    riskScore += f.severity === 'CRITICAL' ? 60 : 35;
  }
  riskScore = Math.min(100, riskScore);

  const latencyUs = Number(process.hrtime.bigint() - startNs) / 1000;

  return {
    decision: deduped.length > 0 ? 'BLOCK' : 'ALLOW',
    riskScore,
    findings: deduped,
    decodedBase64Count: decodedCandidates.length,
    decodedUrlPasses,
    replacedHomoglyphCount,
    strippedZeroWidthCount,
    extractedAddresses: [...extractedSet],
    latencyUs,
  };
}
