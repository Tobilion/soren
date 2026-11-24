import { err, ok, type Result } from '@/contract';

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' | '%' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenize(input: string): Result<Token[]> {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input.charAt(i);
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < input.length) {
        const c = input.charAt(i);
        if ((c >= '0' && c <= '9') || c === '.') {
          if (c === '.') dotCount += 1;
          if (dotCount > 1) {
            return err({
              code: 'INVALID',
              message: `Malformed number near "${numStr + c}".`,
              retryable: false,
            });
          }
          numStr += c;
          i += 1;
        } else {
          break;
        }
      }
      const parsed = Number(numStr);
      if (!Number.isFinite(parsed)) {
        return err({
          code: 'INVALID',
          message: `Invalid number "${numStr}".`,
          retryable: false,
        });
      }
      tokens.push({ type: 'num', value: parsed });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '%') {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }

    return err({
      code: 'INVALID',
      message: `Unexpected character "${ch}" in math expression.`,
      retryable: false,
    });
  }

  return ok(tokens);
}

/**
 * Recursive-descent arithmetic evaluator supporting +, -, *, /, %, ^, and parentheses.
 * Never invokes eval or new Function.
 */
export function evaluateSafeMath(rawInput: string): Result<string> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return err({ code: 'INVALID', message: 'Empty math expression.', retryable: false });
  }

  const tokRes = tokenize(trimmed);
  if (!tokRes.ok) return tokRes;
  const tokens = tokRes.value;
  if (tokens.length === 0) {
    return err({ code: 'INVALID', message: 'No expression to evaluate.', retryable: false });
  }

  let pos = 0;

  function peek(): Token | undefined {
    return tokens[pos];
  }

  function consume(): Token | undefined {
    const t = tokens[pos];
    pos += 1;
    return t;
  }

  function parseExpression(): Result<number> {
    const leftRes = parseTerm();
    if (!leftRes.ok) return leftRes;
    let value = leftRes.value;

    while (true) {
      const next = peek();
      if (next?.type === 'op' && (next.value === '+' || next.value === '-')) {
        consume();
        const rightRes = parseTerm();
        if (!rightRes.ok) return rightRes;
        value = next.value === '+' ? value + rightRes.value : value - rightRes.value;
      } else {
        break;
      }
    }
    return ok(value);
  }

  function parseTerm(): Result<number> {
    const leftRes = parsePower();
    if (!leftRes.ok) return leftRes;
    let value = leftRes.value;

    while (true) {
      const next = peek();
      if (next?.type === 'op' && (next.value === '*' || next.value === '/' || next.value === '%')) {
        consume();
        const rightRes = parsePower();
        if (!rightRes.ok) return rightRes;
        if (next.value === '*') {
          value *= rightRes.value;
        } else if (next.value === '/') {
          if (rightRes.value === 0) {
            return err({
              code: 'INVALID',
              message: 'Division by zero is undefined.',
              retryable: false,
            });
          }
          value /= rightRes.value;
        } else {
          if (rightRes.value === 0) {
            return err({
              code: 'INVALID',
              message: 'Modulo by zero is undefined.',
              retryable: false,
            });
          }
          value %= rightRes.value;
        }
      } else {
        break;
      }
    }
    return ok(value);
  }

  function parsePower(): Result<number> {
    const baseRes = parseUnary();
    if (!baseRes.ok) return baseRes;
    const next = peek();
    if (next?.type === 'op' && next.value === '^') {
      consume();
      const expRes = parsePower();
      if (!expRes.ok) return expRes;
      const pow = Math.pow(baseRes.value, expRes.value);
      if (!Number.isFinite(pow)) {
        return err({
          code: 'INVALID',
          message: 'Exponentiation produced a non-finite number.',
          retryable: false,
        });
      }
      return ok(pow);
    }
    return baseRes;
  }

  function parseUnary(): Result<number> {
    const next = peek();
    if (next?.type === 'op' && (next.value === '+' || next.value === '-')) {
      consume();
      const subRes = parseUnary();
      if (!subRes.ok) return subRes;
      return ok(next.value === '-' ? -subRes.value : subRes.value);
    }
    return parsePrimary();
  }

  function parsePrimary(): Result<number> {
    const next = peek();
    if (!next) {
      return err({
        code: 'INVALID',
        message: 'Unexpected end of expression.',
        retryable: false,
      });
    }
    if (next.type === 'num') {
      consume();
      return ok(next.value);
    }
    if (next.type === 'lparen') {
      consume();
      const inner = parseExpression();
      if (!inner.ok) return inner;
      const closing = peek();
      if (closing?.type !== 'rparen') {
        return err({
          code: 'INVALID',
          message: 'Unmatched opening parenthesis "(".',
          retryable: false,
        });
      }
      consume();
      return inner;
    }
    return err({
      code: 'INVALID',
      message: 'Unexpected token in arithmetic expression.',
      retryable: false,
    });
  }

  const evalRes = parseExpression();
  if (!evalRes.ok) return evalRes;

  if (pos < tokens.length) {
    return err({
      code: 'INVALID',
      message: 'Unexpected extra parenthesis or trailing input.',
      retryable: false,
    });
  }

  if (!Number.isFinite(evalRes.value)) {
    return err({
      code: 'INVALID',
      message: 'Result is not a finite number.',
      retryable: false,
    });
  }

  const cleaned = Number(evalRes.value.toPrecision(12));
  return ok(String(cleaned));
}

export function looksLikeMathExpression(input: string): boolean {
  const s = input.trim();
  if (!s) return false;
  if (/^calc\s+/i.test(s)) return true;
  if (/^[0-9+\-*/^%().\s]+$/.test(s)) {
    return /[0-9(]/.test(s) && /[+\-*/^%(]/.test(s);
  }
  return false;
}
