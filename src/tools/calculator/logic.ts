export type CalcMode = 'standard' | 'scientific' | 'programmer';
export type BitWidth = 8 | 16 | 32 | 64;
export type ProgBase = 10 | 16 | 2 | 8;

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let end = i;
      if (expr.slice(i, i + 2).toLowerCase() === '0x') {
        end += 2;
        while (end < expr.length && /[0-9a-fA-F]/.test(expr[end]!)) end += 1;
        tokens.push({ type: 'num', value: Number.parseInt(expr.slice(i + 2, end), 16) });
        i = end;
        continue;
      }
      if (expr.slice(i, i + 2).toLowerCase() === '0b') {
        end += 2;
        while (end < expr.length && /[01]/.test(expr[end]!)) end += 1;
        tokens.push({ type: 'num', value: Number.parseInt(expr.slice(i + 2, end), 2) });
        i = end;
        continue;
      }
      while (end < expr.length && /[0-9.]/.test(expr[end]!)) end += 1;
      const raw = expr.slice(i, end);
      const val = Number(raw);
      if (!Number.isFinite(val)) throw new Error(`Invalid number "${raw}"`);
      tokens.push({ type: 'num', value: val });
      i = end;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let end = i + 1;
      while (end < expr.length && /[a-zA-Z0-9_]/.test(expr[end]!)) end += 1;
      tokens.push({ type: 'ident', value: expr.slice(i, end).toLowerCase() });
      i = end;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
    } else if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
    } else if ('+-*/%^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
    } else {
      throw new Error(`Unexpected character "${ch}"`);
    }
  }
  return tokens;
}

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

const FUNCTIONS: Record<string, (x: number) => number> = {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  sqrt: (x) => {
    if (x < 0) throw new Error('Square root of negative number');
    return Math.sqrt(x);
  },
  abs: (x) => Math.abs(x),
  ln: (x) => {
    if (x <= 0) throw new Error('Log domain error');
    return Math.log(x);
  },
  log: (x) => {
    if (x <= 0) throw new Error('Log domain error');
    return Math.log10(x);
  },
};

export function cleanFloatNoise(n: number): number {
  if (!Number.isFinite(n)) throw new Error('Numeric overflow');
  if (Math.abs(n) < 1e-14) return 0;
  return Number(n.toPrecision(12));
}

export function evaluateExpression(raw: string): { ok: true; value: number; formatted: string } | { ok: false; error: string } {
  try {
    const tokens = tokenize(raw.trim());
    if (tokens.length === 0) return { ok: false, error: 'Empty expression' };
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr(): number {
      let left = parseTerm();
      while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[+-]$/)) {
        const op = (consume() as { type: 'op'; value: string }).value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm(): number {
      let left = parsePower();
      while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[*/%]$/)) {
        const op = (consume() as { type: 'op'; value: string }).value;
        const right = parsePower();
        if ((op === '/' || op === '%') && right === 0) {
          throw new Error('Division by zero');
        }
        if (op === '*') left *= right;
        else if (op === '/') left /= right;
        else left %= right;
      }
      return left;
    }

    function parsePower(): number {
      const base = parseUnary();
      if (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value === '^') {
        consume();
        return Math.pow(base, parsePower());
      }
      return base;
    }

    function parseUnary(): number {
      const t = peek();
      if (t?.type === 'op' && (t.value === '-' || t.value === '+')) {
        consume();
        const inner = parseUnary();
        return t.value === '-' ? -inner : inner;
      }
      return parsePrimary();
    }

    function parsePrimary(): number {
      const t = consume();
      if (!t) throw new Error('Unexpected end of expression');
      if (t.type === 'num') return t.value;
      if (t.type === 'lparen') {
        const val = parseExpr();
        if (consume()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
        return val;
      }
      if (t.type === 'ident') {
        if (t.value in CONSTANTS) return CONSTANTS[t.value]!;
        if (t.value in FUNCTIONS) {
          if (consume()?.type !== 'lparen') throw new Error(`Expected "(" after ${t.value}`);
          const arg = parseExpr();
          if (consume()?.type !== 'rparen') throw new Error(`Missing ")" after ${t.value}`);
          return FUNCTIONS[t.value]!(arg);
        }
        throw new Error(`Unknown symbol "${t.value}"`);
      }
      throw new Error('Invalid syntax');
    }

    const rawVal = parseExpr();
    if (pos < tokens.length) throw new Error('Unexpected trailing input');
    const clean = cleanFloatNoise(rawVal);
    return { ok: true, value: clean, formatted: String(clean) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Syntax error' };
  }
}

export function maskToBitWidth(n: number, bits: BitWidth): bigint {
  const big = BigInt(Math.trunc(n));
  const mask = (1n << BigInt(bits)) - 1n;
  return BigInt.asIntN(bits, big & mask);
}

export function formatProgrammerRepresentations(n: number, bits: BitWidth): Record<ProgBase, string> {
  const unsignedMask = (1n << BigInt(bits)) - 1n;
  const masked = BigInt(Math.trunc(n)) & unsignedMask;
  const signed = BigInt.asIntN(bits, masked);
  return {
    10: signed.toString(10),
    16: masked.toString(16).toUpperCase(),
    2: masked.toString(2),
    8: masked.toString(8),
  };
}
