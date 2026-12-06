// Phase 10b — secret detection rules.
//
// Two layers:
//  1. Format rules for well-known key prefixes (AWS, GitHub, Stripe, ...).
//  2. Entropy rules for assignments and quoted blobs that do not match a known
//     format. Entropy candidates pass an allow-list for hashes, UUIDs, example
//     placeholders, URLs, paths and identifiers.
//
// A rule returns the candidate value; the scanner is responsible for masking it
// before it leaves the engine.

import type { SecretSeverity } from '@/contract/powerSecrets';

export interface SecretRule {
  id: string;
  title: string;
  severity: SecretSeverity;
  source: 'pattern' | 'entropy';
  /** Global regex. `capture` selects the secret when it is not the whole match. */
  pattern: RegExp;
  capture?: number;
  /** Minimum Shannon entropy for entropy rules. */
  minEntropy?: number;
}

export const SECRET_RULES: readonly SecretRule[] = [
  {
    id: 'aws-access-key',
    title: 'AWS access key ID',
    severity: 'critical',
    source: 'pattern',
    pattern: /\bAKIA[0-9A-Z]{16}\b/g,
  },
  {
    id: 'aws-secret-key',
    title: 'AWS secret access key assignment',
    severity: 'critical',
    source: 'pattern',
    pattern: /aws_?secret_?access_?key\s*[:=]\s*["']?([A-Za-z0-9/+=]{40})/gi,
    capture: 1,
  },
  {
    id: 'github-token',
    title: 'GitHub personal access token',
    severity: 'critical',
    source: 'pattern',
    pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g,
  },
  {
    id: 'github-fine-grained-token',
    title: 'GitHub fine-grained token',
    severity: 'critical',
    source: 'pattern',
    pattern: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/g,
  },
  {
    id: 'gitlab-token',
    title: 'GitLab personal access token',
    severity: 'critical',
    source: 'pattern',
    pattern: /\bglpat-[A-Za-z0-9_-]{20,}\b/g,
  },
  {
    id: 'google-api-key',
    title: 'Google API key',
    severity: 'high',
    source: 'pattern',
    pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g,
  },
  {
    id: 'stripe-live-secret',
    title: 'Stripe live secret key',
    severity: 'critical',
    source: 'pattern',
    pattern: /\bsk_live_[0-9A-Za-z]{24,}\b/g,
  },
  {
    id: 'slack-token',
    title: 'Slack token',
    severity: 'high',
    source: 'pattern',
    pattern: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
  },
  {
    id: 'slack-webhook',
    title: 'Slack incoming webhook URL',
    severity: 'high',
    source: 'pattern',
    pattern: /https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]+/g,
  },
  {
    id: 'discord-webhook',
    title: 'Discord webhook URL',
    severity: 'high',
    source: 'pattern',
    pattern: /https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+/g,
  },
  {
    id: 'sendgrid-key',
    title: 'SendGrid API key',
    severity: 'high',
    source: 'pattern',
    pattern: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b/g,
  },
  {
    id: 'npm-token',
    title: 'npm access token',
    severity: 'high',
    source: 'pattern',
    pattern: /\bnpm_[A-Za-z0-9]{36}\b/g,
  },
  {
    id: 'pypi-token',
    title: 'PyPI upload token',
    severity: 'high',
    source: 'pattern',
    pattern: /\bpypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}\b/g,
  },
  {
    id: 'openai-key',
    title: 'OpenAI API key',
    severity: 'critical',
    source: 'pattern',
    pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/g,
  },
  {
    id: 'anthropic-key',
    title: 'Anthropic API key',
    severity: 'critical',
    source: 'pattern',
    pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g,
  },
  {
    id: 'private-key-block',
    title: 'Private key block',
    severity: 'critical',
    source: 'pattern',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g,
  },
  {
    id: 'json-web-token',
    title: 'JSON Web Token',
    severity: 'high',
    source: 'pattern',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  },
  {
    id: 'basic-auth-url',
    title: 'Credentials in a URL',
    severity: 'high',
    source: 'pattern',
    pattern: /\bhttps?:\/\/[^/\s:@]+:([^/\s@]{8,})@/g,
    capture: 1,
  },
  {
    id: 'connection-string-password',
    title: 'Database connection string password',
    severity: 'critical',
    source: 'pattern',
    pattern: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^:\s/]+:([^@\s/]{8,})@/g,
    capture: 1,
  },
  {
    id: 'azure-storage-key',
    title: 'Azure storage account key',
    severity: 'critical',
    source: 'pattern',
    pattern: /\bAccountKey=([A-Za-z0-9+/=]{40,})/g,
    capture: 1,
  },
  {
    id: 'mailgun-key',
    title: 'Mailgun API key',
    severity: 'high',
    source: 'pattern',
    pattern: /\bkey-[0-9a-zA-Z]{32}\b/g,
  },
  {
    id: 'digitalocean-token',
    title: 'DigitalOcean token',
    severity: 'high',
    source: 'pattern',
    pattern: /\bdop_v1_[a-f0-9]{64}\b/g,
  },
  {
    id: 'shopify-token',
    title: 'Shopify access token',
    severity: 'high',
    source: 'pattern',
    pattern: /\bshp(?:at|ca|pa|ss)_[a-fA-F0-9]{32}\b/g,
  },
  {
    id: 'generic-quoted-assignment',
    title: 'Quoted secret assignment',
    severity: 'medium',
    source: 'entropy',
    pattern:
      /(?:api[_-]?key|secret|token|password|passwd|pwd|access[_-]?key|private[_-]?key)\s*[:=]\s*["'`]([^"'`\s]{12,})["'`]/gi,
    capture: 1,
    minEntropy: 2.8,
  },
  {
    id: 'generic-env-assignment',
    title: 'Secret-looking environment value',
    severity: 'medium',
    source: 'entropy',
    pattern:
      /(?:^|\n)\s*[A-Z0-9_]*(?:API[_-]?KEY|SECRET|TOKEN|PASSWORD|PASSWD|PWD|ACCESS[_-]?KEY|PRIVATE[_-]?KEY)[A-Z0-9_]*\s*=\s*([^\s#"']{16,})/g,
    capture: 1,
    minEntropy: 2.8,
  },
  {
    id: 'generic-high-entropy',
    title: 'High-entropy string',
    severity: 'medium',
    source: 'entropy',
    pattern: /["'`]([A-Za-z0-9+/=_-]{32,})["'`]/g,
    capture: 1,
    minEntropy: 4.2,
  },
];

/** Shannon entropy in bits per character. */
export function shannonEntropy(value: string): number {
  if (value.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const character of value) {
    counts.set(character, (counts.get(character) ?? 0) + 1);
  }
  let entropy = 0;
  for (const count of counts.values()) {
    const probability = count / value.length;
    entropy -= probability * Math.log2(probability);
  }
  return entropy;
}

const PLACEHOLDER_PATTERNS: readonly RegExp[] = [
  /^(?:x{6,}|\*{3,}|\.{3,}|-{3,}|_{3,})$/i,
  /^(?:<[^>]*>|\$\{[^}]*\}|\{\{[^}]*\}\}|%[A-Z0-9_]+%)$/i,
  /^(?:true|false|null|undefined|none|todo|fixme)$/i,
  /^(?:example|sample|placeholder|changeme|change[-_]me|replace[-_]?me|insert[-_]?here|not[-_]?a[-_]?real[-_]?(?:key|token|secret))$/i,
  /^(?:your|my)[-_ ]?(?:api[-_]?key|token|secret|password)$/i,
  /^(?:your|my)[-_ ].*(?:here|key|token|secret|password)$/i,
  /^(?:dummy|fake|test)[-_]?(?:key|token|secret|password|value)?$/i,
  /^(?:example|sample|placeholder|dummy|fake|test)[-_].+$/i,
  /^(?:AKIAIOSFODNN7EXAMPLE|wJalrXUtnFEMI\/K7MDENG\/bPxRfiCYEXAMPLEKEY)$/,
];

const ALLOWED_VALUE_PATTERNS: readonly RegExp[] = [
  // UUIDs are identifiers, not secrets.
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  // Hex digests (MD5, SHA-1, SHA-256, SHA-512).
  /^(?:[a-f0-9]{32}|[a-f0-9]{40}|[a-f0-9]{64}|[a-f0-9]{128})$/i,
  // Lockfile integrity values.
  /^sha(?:1|256|384|512)-[A-Za-z0-9+/=]+$/,
  // Inline images and other data URLs.
  /^data:[a-z]+\/[a-z0-9.+-]+;base64,/i,
  // URLs and filesystem paths.
  /^(?:https?|ftp):\/\//i,
  /^[A-Za-z]:\\/,
  /^\//,
  // Dotted identifiers (module paths, version strings).
  /^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)+$/,
];

/**
 * Returns true when a candidate is a placeholder, an identifier or another
 * known non-secret. This is deliberately conservative: it must not suppress
 * plausible keys, only documented examples and structured identifiers.
 */
export function isAllowedSecretCandidate(value: string): boolean {
  const candidate = value.trim();
  if (candidate.length < 8) return true;
  if (/^(.)\1+$/.test(candidate)) return true;
  // A JWT is dot-separated and would otherwise look like a dotted identifier.
  if (/^eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}$/.test(candidate)) {
    return false;
  }
  for (const pattern of PLACEHOLDER_PATTERNS) {
    if (pattern.test(candidate)) return true;
  }
  for (const pattern of ALLOWED_VALUE_PATTERNS) {
    if (pattern.test(candidate)) return true;
  }
  return false;
}

/**
 * Masks a matched value. At most the first four characters are kept so the
 * user can recognize the key family without exposing the secret.
 */
export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 8) return '••••••••';
  const prefix = trimmed.slice(0, 4);
  return `${prefix}${'•'.repeat(8)}`;
}
