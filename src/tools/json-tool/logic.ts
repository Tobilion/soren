export interface JsonValidationResult {
  valid: boolean;
  parsed?: unknown;
  formatted?: string;
  minified?: string;
  error?: string;
  line?: number;
  column?: number;
}

function positionFromIndex(source: string, index: number): { line: number; column: number } {
  const clamped = Math.max(0, Math.min(source.length, index));
  const slice = source.slice(0, clamped);
  const lines = slice.split('\n');
  return { line: lines.length, column: (lines[lines.length - 1]?.length ?? 0) + 1 };
}

export function validateAndFormatJson(raw: string): JsonValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'JSON input is empty', line: 1, column: 1 };
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return {
      valid: true,
      parsed,
      formatted: JSON.stringify(parsed, null, 2),
      minified: JSON.stringify(parsed),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON';
    let line = 1;
    let column = 1;
    const posMatch = msg.match(/position\s+(\d+)/i);
    const lcMatch = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    if (lcMatch) {
      line = Number(lcMatch[1]);
      column = Number(lcMatch[2]);
    } else if (posMatch) {
      const pos = positionFromIndex(raw, Number(posMatch[1]));
      line = pos.line;
      column = pos.column;
    }
    return { valid: false, error: msg, line, column };
  }
}
