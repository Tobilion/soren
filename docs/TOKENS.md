# Design Tokens

Soren uses a strict three-layer CSS custom property architecture in `src/ui/tokens.css` paired with `src/ui/themes.json`:

1. **Primitives:** Raw theme palette variables (`--p-cream-bg`, `--p-graphite-bg`, `--p-midnight-bg`, etc.).
2. **Semantic:** `--bg`, `--surface`, `--surface-2`, `--surface-paper`, `--surface-terminal`, `--border`, `--text`, `--text-muted`, `--heading`, `--accent`, `--accent-contrast`, `--accent-soft`, `--ok`, `--warn`, `--danger`, `--focus`, `--win-close`, `--win-min`, `--win-max`.
3. **Window Chrome:** `--chrome-height` (`32px` for `windows`, `36px` for `mac` and `minimal`), `--chrome-close`, `--chrome-min`, `--chrome-zoom`, `--chrome-fg`, `--chrome-hover`, `--chrome-close-hover`, `--chrome-close-hover-fg`, `--chrome-terminal-hover`.
4. **Component & Layout:** `--win-radius` (precedence: `user override > style default > theme default`), `--btn-radius`, `--density`, `--glass-blur`, `--glass-tint`, `--glass-edge`, `--dock-bg`, `--topbar-bg`, `--dur-*`, `--ease-*`, `--font-ui`, `--font-serif`, `--font-mono`, and z-index scale.

## WCAG AA Calibration

All 3 themes (`cream`, `graphite`, `midnight`) x 6 accents (`ember`, `lime`, `violet`, `rose`, `teal`, `gold`) and all 3 window chrome styles (`mac`, `windows`, `minimal`) are verified in `src/shell/theme/__tests__/contrast.test.ts` to meet >= 4.5:1 for text/titles and >= 3.0:1 for chrome glyphs & interactive borders (including `closeHoverFg` on `closeHover`).
