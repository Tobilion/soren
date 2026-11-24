import type { ToolDefinition } from '@/contract';
import { registerTool } from '@/core/registry';
import { Base64UrlTool } from './base64-url/Base64UrlTool';
import { CalculatorTool } from './calculator/CalculatorTool';
import { ColorPickerTool } from './color-picker/ColorPickerTool';
import { JsonTool } from './json-tool/JsonTool';
import { PomodoroTool } from './pomodoro/PomodoroTool';
import { RegexTesterTool } from './regex-tester/RegexTesterTool';
import { TimerTool } from './timer/TimerTool';
import { UnitConverterTool } from './unit-converter/UnitConverterTool';

let toolsRegistered = false;

export const STARTER_TOOLS: ToolDefinition[] = [
  {
    id: 'calculator',
    manifest: {
      name: 'Calculator',
      icon: 'calculator',
      keywords: ['calc', 'math', 'scientific', 'programmer', 'hex', 'binary'],
      description: 'Standard, Scientific, and Programmer (HEX/BIN/OCT/DEC) calculator',
      category: 'math',
      defaultSize: { w: 340, h: 520 },
      minSize: { w: 300, h: 420 },
      pinnable: true,
    },
    Tool: CalculatorTool,
  },
  {
    id: 'unit-converter',
    manifest: {
      name: 'Unit Converter',
      icon: 'ruler',
      keywords: ['unit', 'convert', 'si', 'iec', 'kib', 'mb', 'temp', 'currency'],
      description: 'Length, mass, temperature, SI/IEC data sizes, speed, time, currency',
      category: 'convert',
      defaultSize: { w: 500, h: 420 },
      minSize: { w: 380, h: 320 },
      pinnable: true,
    },
    Tool: UnitConverterTool,
  },
  {
    id: 'json-tool',
    manifest: {
      name: 'JSON Formatter',
      icon: 'braces',
      keywords: ['json', 'format', 'minify', 'validate', 'tree'],
      description: 'Format, minify, validate with line/column errors, and inspect JSON tree',
      category: 'dev',
      defaultSize: { w: 620, h: 480 },
      minSize: { w: 400, h: 340 },
      pinnable: true,
    },
    Tool: JsonTool,
  },
  {
    id: 'base64-url',
    manifest: {
      name: 'Base64 & URL Codec',
      icon: 'binary',
      keywords: ['base64', 'url', 'encode', 'decode', 'utf8'],
      description: 'UTF-8 safe Base64 and URL component encoder/decoder',
      category: 'dev',
      defaultSize: { w: 480, h: 420 },
      minSize: { w: 360, h: 320 },
      pinnable: true,
    },
    Tool: Base64UrlTool,
  },
  {
    id: 'regex-tester',
    manifest: {
      name: 'Regex Tester',
      icon: 'regex',
      keywords: ['regex', 'regexp', 'match', 'groups', 'flags'],
      description: 'Live flags, capture groups, and Web Worker timeout protection',
      category: 'dev',
      defaultSize: { w: 560, h: 480 },
      minSize: { w: 380, h: 340 },
      pinnable: true,
    },
    Tool: RegexTesterTool,
  },
  {
    id: 'color-picker',
    manifest: {
      name: 'Color & Contrast',
      icon: 'palette',
      keywords: ['color', 'hex', 'rgb', 'hsl', 'wcag', 'contrast'],
      description: 'HEX/RGB/HSL conversion and WCAG AA/AAA legibility check',
      category: 'design',
      defaultSize: { w: 460, h: 440 },
      minSize: { w: 360, h: 340 },
      pinnable: true,
    },
    Tool: ColorPickerTool,
  },
  {
    id: 'pomodoro',
    manifest: {
      name: 'Pomodoro',
      icon: 'timer',
      keywords: ['pomodoro', 'focus', 'break', 'interval'],
      description: 'Configurable 25/5/15x4 intervals integrated directly with Focus Sessions',
      category: 'focus',
      defaultSize: { w: 420, h: 460 },
      minSize: { w: 340, h: 360 },
      pinnable: true,
    },
    Tool: PomodoroTool,
  },
  {
    id: 'timer',
    manifest: {
      name: 'Timers & Stopwatch',
      icon: 'clock',
      keywords: ['timer', 'countdown', 'stopwatch', 'lap', 'alarm'],
      description: 'Up to 10 named countdown timers with 30s alarm chime + lap stopwatch',
      category: 'focus',
      defaultSize: { w: 420, h: 460 },
      minSize: { w: 340, h: 340 },
      pinnable: true,
    },
    Tool: TimerTool,
  },
];

export function registerAllTools(): void {
  if (toolsRegistered) return;
  toolsRegistered = true;
  for (const tool of STARTER_TOOLS) {
    registerTool(tool);
  }
}
