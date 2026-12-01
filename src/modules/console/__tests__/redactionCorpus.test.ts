// Phase 8b — redaction true/false-positive corpus (all strings are fake).

import { describe, expect, it } from 'vitest';
import { redact } from '../logic/redact';

// Fake secrets are assembled at runtime so scanners never see a complete token.
const build = (...parts: string[]): string => parts.join('');

const TRUE_POSITIVES = [
  build('AKIA', 'IOSFODNN7EXAMPLE'),
  build('ghp_', '1234567890abcdefghij', '1234567890abcd'),
  build('github_pat_', '1234567890abcdefghij', '_1234567890abcdefghij'),
  build('eyJhbGciOiJIUzI1NiJ9', '.eyJzdWIiOiIxIn0', '.abc123def456'),
  build('-----BEGIN RSA PRIVATE KEY-----', '\nMIIEowIBAAKCAQEAfake\n', '-----END RSA PRIVATE KEY-----'),
  build('AWS_SECRET_ACCESS_KEY=', 'wJalrXUtnFEMI/K7MDENG/', 'bPxRfiCYEXAMPLEKEY'),
  build('Authorization: Bearer ', 'abcdef1234567890'),
  build('https://user:', 'password', '@example.test/path'),
  build('STRIPE_SECRET_KEY=', 'sk_test_fake1234567890'),
  build('sk-', 'abcdefghijklmnopqrstuvwxyz0123456789'),
  build('xoxb-', 'FAKE-TEST-TOKEN-NOT-REAL-1234567890'),
  build('glpat-', 'abcdefghijklmnopqrstuv'),
  build('AIza', 'SyDUMMY1234567890abcdefghijklmnopqrstu'),
  build('//registry.npmjs.org/:_authToken=', 'abcdefghijklmnopqrstuvwxyz'),
];

const FALSE_POSITIVES = [
  '8f3b2c1a9d4e701234567890abcdef1234567890',
  '550e8400-e29b-41d4-a716-446655440000',
  'Run npm test before pushing',
  'See docs/SECURITY.md for the password policy',
  'DATABASE_URL=postgres://localhost:5432/soren',
  'API_KEY_NAME=PUBLIC_EXAMPLE',
];

describe('redaction corpus (Phase 8b)', () => {
  it('redacts every planted fake secret', () => {
    for (const sample of TRUE_POSITIVES) {
      const result = redact(sample);
      expect(result, sample).not.toContain(sample);
      expect(result, sample).toContain('[REDACTED');
    }
  });

  it('preserves SHAs, UUIDs and non-secret text', () => {
    for (const sample of FALSE_POSITIVES) {
      expect(redact(sample), sample).toBe(sample);
    }
  });
});
