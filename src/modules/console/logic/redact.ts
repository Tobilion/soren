const PRIVATE_KEY_BLOCK_RE =
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g;

const AWS_ACCESS_KEY_RE = /\b(?:AKIA|ASIA|AROA|AIDA)[0-9A-Z]{16}\b/g;
const AWS_SECRET_LINE_RE =
  /\b(aws_secret_access_key|aws_session_token)\s*([:=])\s*(['"]?)([A-Za-z0-9/+=]{16,})\3/gi;

const GITHUB_TOKEN_RE =
  /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g;

const JWT_RE =
  /\beyJ[A-Za-z0-9_-]{6,}\.eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/g;

const ENV_SECRET_KEY_RE =
  /(^|[\s;|&])([A-Z][A-Z0-9_]*(?:SECRET|TOKEN|KEY|PASSWORD|PASSWD|PWD|AUTH|CREDENTIAL|DSN|PRIVATE|API_KEY|ACCESS_KEY|DATABASE_URL|CONNECTION_STRING))\s*=\s*("[^"\n]*"|'[^'\n]*'|[^\s\n;#]+)/gm;

const URL_CREDENTIALS_RE = /([a-z][a-z0-9+.-]*:\/\/[^:\s/@]+:)([^@\s"']+)(@)/gi;

const BEARER_HEADER_RE = /\b(Bearer)\s+([A-Za-z0-9\-._~+/]+=*)/gi;
const PROVIDER_TOKEN_RE =
  /\b(?:sk-[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|glpat-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{25,})\b/g;
const NPM_AUTH_TOKEN_RE = /(_authToken)\s*=\s*([A-Za-z0-9+/=_-]{16,})/gi;

/**
 * Pure secret redactor for terminal output and clipboard export.
 * Explicitly preserves git commit SHAs (7-40 hex chars) and UUIDs.
 */
export function redact(text: string): string {
  if (!text) return text;

  let out = text.replace(PRIVATE_KEY_BLOCK_RE, '[REDACTED:PRIVATE_KEY]');
  out = out.replace(GITHUB_TOKEN_RE, '[REDACTED:GITHUB_TOKEN]');
  out = out.replace(AWS_ACCESS_KEY_RE, '[REDACTED:AWS_ACCESS_KEY]');
  out = out.replace(AWS_SECRET_LINE_RE, '$1$2$3[REDACTED]$3');
  out = out.replace(JWT_RE, '[REDACTED:JWT]');
  out = out.replace(BEARER_HEADER_RE, '$1 [REDACTED:TOKEN]');
  out = out.replace(PROVIDER_TOKEN_RE, '[REDACTED:PROVIDER_TOKEN]');
  out = out.replace(NPM_AUTH_TOKEN_RE, '$1=[REDACTED]');
  out = out.replace(URL_CREDENTIALS_RE, '$1[REDACTED]$3');
  out = out.replace(ENV_SECRET_KEY_RE, '$1$2=[REDACTED]');
  return out;
}
