import { beforeEach, describe, expect, it } from 'vitest';
import { resetServices, setServices } from '@/services';
import { MockStorageService } from '@/services/storage/storage.mock';
import { decodeUrlComponentSafe, decodeUtf8Base64, encodeUrlComponentSafe, encodeUtf8Base64 } from '../base64-url/logic';
import { evaluateExpression, formatProgrammerRepresentations } from '../calculator/logic';
import {
  computeContrastRatio,
  evaluateWcagContrast,
  formatColorHistoryEntry,
  hexToRgb,
  normalizeHex,
  parseColorHistoryInput,
  rgbToHsl,
} from '../color-picker/logic';
import { validateAndFormatJson } from '../json-tool/logic';
import {
  executeRegexSync,
  formatRegexHistoryInput,
  parseRegexHistoryInput,
} from '../regex-tester/logic';
import { appendToolHistory, loadToolHistoryMap } from '../shared/useToolHistory';
import { convertUnit } from '../unit-converter/logic';

describe('Phase 4B Toolbox pure tool logic', () => {
  beforeEach(() => {
    resetServices();
    setServices({ storage: new MockStorageService() });
  });

  it('Calculator: evaluates 0.1+0.2 === 0.3, flags 1/0 error, supports Programmer multi-base', () => {
    const sum = evaluateExpression('0.1 + 0.2');
    expect(sum).toEqual({ ok: true, value: 0.3, formatted: '0.3' });

    const div0 = evaluateExpression('1 / 0');
    expect(div0.ok).toBe(false);

    const prog = formatProgrammerRepresentations(255, 8);
    expect(prog[16]).toBe('FF');
    expect(prog[2]).toBe('11111111');
    expect(prog[10]).toBe('-1'); // signed 8-bit 0xFF
  });

  it('Unit Converter: converts SI kB vs IEC KiB, temperature & length', () => {
    expect(convertUnit('data', 1, 'KiB', 'B')).toBe(1024);
    expect(convertUnit('data', 1, 'kB', 'B')).toBe(1000);
    expect(convertUnit('temperature', 100, 'c', 'f')).toBe(212);
    expect(convertUnit('length', 1, 'km', 'm')).toBe(1000);
  });

  it('JSON Tool: formats valid JSON and returns 1-based line/col errors', () => {
    const ok = validateAndFormatJson('{"a":1,"b":[2,3]}');
    expect(ok.valid).toBe(true);
    expect(ok.minified).toBe('{"a":1,"b":[2,3]}');

    const bad = validateAndFormatJson('{\n  "a": \n}');
    expect(bad.valid).toBe(false);
    expect(bad.line).toBeGreaterThanOrEqual(1);
    expect(bad.column).toBeGreaterThanOrEqual(1);
  });

  it('Base64 & URL: preserves UTF-8 emoji/accents and catches bad input', () => {
    const sample = 'Tobi · Lagos 🚀 café';
    const b64 = encodeUtf8Base64(sample);
    expect(decodeUtf8Base64(b64)).toEqual({ ok: true, text: sample });
    expect(decodeUtf8Base64('!!!not-base64!!!').ok).toBe(false);

    const urlEnc = encodeUrlComponentSafe(sample);
    expect(decodeUrlComponentSafe(urlEnc)).toEqual({ ok: true, text: sample });
    expect(decodeUrlComponentSafe('%E0%A4%A').ok).toBe(false);
  });

  it('Regex & Color Picker: captures groups & computes WCAG AA/AAA ratios accurately', () => {
    const rx = executeRegexSync('(\\w+)=(\\d+)', 'g', 'port=3000 retries=2');
    expect(rx.ok).toBe(true);
    expect(rx.matches).toHaveLength(2);
    expect(rx.matches[0]?.groups).toEqual(['port', '3000']);

    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(rgbToHsl(hexToRgb('#000000')!)).toEqual({ h: 0, s: 0, l: 0 });
    const ratio = computeContrastRatio('#111827', '#FFFFFF')!;
    expect(ratio).toBeGreaterThan(15);
    expect(evaluateWcagContrast(ratio)).toEqual({
      aaNormal: true,
      aaLarge: true,
      aaaNormal: true,
      aaaLarge: true,
    });
  });

  it('RegexTesterTool history: formats/parses patterns with slashes and persists capped 20 items', async () => {
    const formatted = formatRegexHistoryInput('https?://([^/]+)', ['g', 'i', 'g']);
    expect(formatted).toBe('/https?://([^/]+)/gi');
    expect(parseRegexHistoryInput(formatted)).toEqual({
      pattern: 'https?://([^/]+)',
      flags: ['g', 'i'],
    });

    for (let i = 1; i <= 25; i += 1) {
      await appendToolHistory('regex-tester', formatRegexHistoryInput(`word${i}`, ['g']), `${i} matches`);
    }
    // Re-recording an existing entry promotes it without duplicating
    await appendToolHistory('regex-tester', formatRegexHistoryInput('word25', ['g']), '25 matches');

    const map = await loadToolHistoryMap();
    const list = map['regex-tester'] ?? [];
    expect(list).toHaveLength(20);
    expect(list[0]?.input).toBe('/word25/g');
    expect(list[19]?.input).toBe('/word6/g');
  });

  it('ColorPickerTool history: formats/parses contrast pairs and persists capped 20 items', async () => {
    const entry = formatColorHistoryEntry('#1f2937', '#fff', 14.32);
    expect(entry).toEqual({ input: '#1F2937 on #FFFFFF', output: '14.32:1' });
    expect(parseColorHistoryInput(entry.input)).toEqual({ fg: '#1F2937', bg: '#FFFFFF' });

    for (let i = 0; i < 24; i += 1) {
      const hex = `#${i.toString(16).padStart(2, '0')}0000`;
      const row = formatColorHistoryEntry(hex, '#FFFFFF', 10 + i * 0.1);
      await appendToolHistory('color-picker', row.input, row.output);
    }

    const map = await loadToolHistoryMap();
    const list = map['color-picker'] ?? [];
    expect(list).toHaveLength(20);
    expect(list[0]?.input).toBe('#170000 on #FFFFFF');
    expect(list[19]?.input).toBe('#040000 on #FFFFFF');
  });
});
