import { z } from 'zod';

export const ThemeIdSchema = z.enum(['cream', 'graphite', 'midnight']);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const AccentIdSchema = z.enum(['ember', 'lime', 'violet', 'rose', 'teal', 'gold']);
export type AccentId = z.infer<typeof AccentIdSchema>;

export const GlassTierSchema = z.enum(['off', 'frosted', 'liquid']);
export type GlassTier = z.infer<typeof GlassTierSchema>;

export const AnimationLevelSchema = z.enum(['full', 'reduced', 'off']);
export type AnimationLevel = z.infer<typeof AnimationLevelSchema>;

export const ThemeTokensSchema = z.object({
  bg: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  surface: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  surface2: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  border: z.string(),
  text: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  textMuted: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  heading: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  ok: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  warn: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  danger: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export type ThemeTokens = z.infer<typeof ThemeTokensSchema>;

export const ThemeFileSchema = z.object({
  version: z.literal(1),
  id: ThemeIdSchema,
  name: z.string().min(1),
  look: z.enum(['light', 'dark']),
  tokens: ThemeTokensSchema,
});

export type ThemeFile = z.infer<typeof ThemeFileSchema>;

export const HomeLayerModeSchema = z.enum(['particles', 'static', 'off']);
export type HomeLayerMode = z.infer<typeof HomeLayerModeSchema>;

export const HomeMouseModeSchema = z.enum(['scatter', 'follow', 'off']);
export type HomeMouseMode = z.infer<typeof HomeMouseModeSchema>;

export const HomeDensitySchema = z.enum(['low', 'medium', 'high']);
export type HomeDensity = z.infer<typeof HomeDensitySchema>;

export const HomeIntroFreqSchema = z.enum(['always', 'daily', 'never']);
export type HomeIntroFreq = z.infer<typeof HomeIntroFreqSchema>;

export const AppearanceSettingsSchema = z.object({
  version: z.literal(1),
  themeId: ThemeIdSchema,
  accentId: AccentIdSchema,
  glass: GlassTierSchema,
  reduceTransparency: z.boolean(),
  radiusPx: z.number().int().min(8).max(24),
  radiusOverridePx: z.number().int().min(8).max(24).nullable().default(null),
  density: z.number().min(0.85).max(1.25),
  animation: AnimationLevelSchema,
  customTheme: ThemeFileSchema.nullable().default(null),
  homeLayer: HomeLayerModeSchema.default('particles'),
  homeMouse: HomeMouseModeSchema.default('scatter'),
  homeDensity: HomeDensitySchema.default('medium'),
  homeIdleMotion: z.boolean().default(true),
  homeIntro: HomeIntroFreqSchema.default('daily'),
  homeLastIntroDate: z.string().nullable().default(null),
  displayName: z.string().max(48).default('there'),
});

export type AppearanceSettings = z.infer<typeof AppearanceSettingsSchema>;
