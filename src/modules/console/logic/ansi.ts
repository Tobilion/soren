export type AnsiTone = 'default' | 'green' | 'amber' | 'red' | 'blue' | 'cyan' | 'magenta' | 'muted';

export interface AnsiSegment {
  text: string;
  tone: AnsiTone;
  bold: boolean;
  dim: boolean;
}

const SGR_REGEX = /\x1b\[([0-9;]*)m/g; // eslint-disable-line no-control-regex

export function parseAnsiSegments(input: string): AnsiSegment[] {
  const segments: AnsiSegment[] = [];
  let tone: AnsiTone = 'default';
  let bold = false;
  let dim = false;
  let lastIndex = 0;

  SGR_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = SGR_REGEX.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: input.slice(lastIndex, match.index),
        tone,
        bold,
        dim,
      });
    }

    const codes = (match[1] || '0').split(';').map((n) => Number(n));
    for (const code of codes) {
      if (code === 0) {
        tone = 'default';
        bold = false;
        dim = false;
      } else if (code === 1) {
        bold = true;
      } else if (code === 2) {
        dim = true;
      } else if (code === 22) {
        bold = false;
        dim = false;
      } else if (code === 31 || code === 91) {
        tone = 'red';
      } else if (code === 32 || code === 92) {
        tone = 'green';
      } else if (code === 33 || code === 93) {
        tone = 'amber';
      } else if (code === 34 || code === 94) {
        tone = 'blue';
      } else if (code === 35 || code === 95) {
        tone = 'magenta';
      } else if (code === 36 || code === 96) {
        tone = 'cyan';
      } else if (code === 90) {
        tone = 'muted';
      } else if (code === 39) {
        tone = 'default';
      }
    }

    lastIndex = SGR_REGEX.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({
      text: input.slice(lastIndex),
      tone,
      bold,
      dim,
    });
  }

  return segments;
}

export function stripAnsiCodes(input: string): string {
  return input.replace(SGR_REGEX, '');
}
