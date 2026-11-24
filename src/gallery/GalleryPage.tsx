import React from 'react';
import { ArrowLeft, Plus, Search, Settings } from 'lucide-react';
import type { ThemeId } from '@/contract';
import { GALLERY_SAMPLE_SHORTCUT, getDefaultShortcutCombo } from '@/core/shortcutDefaults';
import { LogoReveal } from '@/shell/Splash/LogoReveal';
import { getActiveThemeFile } from '@/shell/theme/ThemeEngine';
import { resolveAccentPair } from '@/shell/theme/presets';
import { useThemeStore } from '@/shell/theme/themeStore';
import { effectiveAnimationLevel } from '@/ui/motion';
import GlassFolder from '@/vendor/glass-folder-cards';
import { GlassReveal21st } from '@/vendor/liquid-glass-logo-reveal';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  Kbd,
  Menu,
  pushToast,
  Segmented,
  Skeleton,
  Slider,
  Tabs,
  ToastViewport,
  Toggle,
  Tooltip,
  TooltipProvider,
} from '@/ui/primitives';

export function GalleryPage(): React.ReactElement {
  const settings = useThemeStore((s) => s.settings);
  const hydrateTheme = useThemeStore((s) => s.hydrate);
  const setThemeId = useThemeStore((s) => s.setThemeId);

  const [inputVal, setInputVal] = React.useState('Thermodynamics revision');
  const [toggleOn, setToggleOn] = React.useState(true);
  const [segment, setSegment] = React.useState<'frosted' | 'off' | 'liquid'>('frosted');
  const [sliderVal, setSliderVal] = React.useState(16);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [revealMode, setRevealMode] = React.useState<'soren' | '21st'>('soren');
  const [revealKey, setRevealKey] = React.useState(0);

  React.useEffect(() => {
    void hydrateTheme();
  }, [hydrateTheme]);

  const activeTheme = getActiveThemeFile(settings);
  const accentPair = resolveAccentPair(settings.themeId, settings.accentId, activeTheme.look);
  const animOff = effectiveAnimationLevel(settings.animation) === 'off';

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] p-8">
        <div className="max-w-5xl mx-auto space-y-8">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div>
              <h1 className="font-serif-display text-3xl font-semibold text-[var(--heading)]">
                Soren UI Kit Gallery
              </h1>
              <p className="text-sm text-[var(--text-muted)]">
                All 16 token-driven primitives, states, and vendored liquid-glass previews.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Segmented<ThemeId>
                ariaLabel="Preview theme"
                value={settings.themeId}
                onValueChange={setThemeId}
                options={[
                  { value: 'cream', label: 'Cream' },
                  { value: 'graphite', label: 'Graphite' },
                  { value: 'midnight', label: 'Midnight' },
                ]}
              />
              <a
                href="/"
                className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-sm font-medium rounded-[var(--btn-radius)] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Desk
              </a>
            </div>
          </header>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-[var(--win-radius)] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4">
              <h2 className="font-serif-display text-lg font-semibold text-[var(--heading)]">
                Buttons & Controls
              </h2>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary">Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
                <Button disabled>Disabled</Button>
              </div>
              <div className="flex items-center gap-3">
                <Tooltip content="Quick capture">
                  <IconButton label="Quick capture" variant="primary">
                    <Plus className="w-4 h-4" />
                  </IconButton>
                </Tooltip>
                <IconButton label="Search" variant="secondary">
                  <Search className="w-4 h-4" />
                </IconButton>
                <IconButton label="Settings" variant="ghost">
                  <Settings className="w-4 h-4" />
                </IconButton>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Toggle checked={toggleOn} onCheckedChange={setToggleOn} label="Notifications" />
                <Segmented<'frosted' | 'off' | 'liquid'>
                  ariaLabel="Glass mode"
                  value={segment}
                  onValueChange={setSegment}
                  options={[
                    { value: 'off', label: 'Off' },
                    { value: 'frosted', label: 'Frosted' },
                    { value: 'liquid', label: 'Liquid' },
                  ]}
                />
              </div>
              <div className="space-y-1">
                <span className="text-xs text-[var(--text-muted)]">Slider: {sliderVal}px</span>
                <Slider
                  ariaLabel="Sample slider"
                  min={8}
                  max={24}
                  value={sliderVal}
                  onValueChange={setSliderVal}
                />
              </div>
            </div>

            <div className="rounded-[var(--win-radius)] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4">
              <h2 className="font-serif-display text-lg font-semibold text-[var(--heading)]">
                Inputs, Badges, Overlays & Toast
              </h2>
              <Input
                label="Reminder title"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
              />
              <Input
                label="Validation error example"
                defaultValue="invalid"
                error="Enter a valid workspace name."
              />
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">Neutral</Badge>
                <Badge tone="ok">AA Pass 7.2:1</Badge>
                <Badge tone="warn">Degraded</Badge>
                <Badge tone="danger">Offline</Badge>
                <Badge tone="accent">Active</Badge>
                <Kbd>{getDefaultShortcutCombo('palette.open')}</Kbd>
                <Kbd>Esc</Kbd>
              </div>
              <div className="flex flex-wrap gap-2">
                <Dialog
                  open={dialogOpen}
                  onOpenChange={setDialogOpen}
                  title="Sample Dialog"
                  description="Keyboard-accessible Radix dialog styled with Soren tokens."
                  trigger={<Button variant="secondary">Open Dialog</Button>}
                >
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button variant="primary" onClick={() => setDialogOpen(false)}>
                      Confirm
                    </Button>
                  </div>
                </Dialog>

                <Menu
                  trigger={<Button variant="secondary">Open Menu</Button>}
                  items={[
                    {
                      id: 'one',
                      label: 'Duplicate window',
                      shortcut: GALLERY_SAMPLE_SHORTCUT,
                      onSelect: () => {},
                    },
                    { id: 'two', label: 'Reset layout', danger: true, onSelect: () => {} },
                  ]}
                />

                <Button
                  variant="primary"
                  onClick={() =>
                    pushToast({
                      title: 'Study session',
                      description: 'Reminder action triggered cleanly.',
                      tone: 'ok',
                      actionLabel: 'Open',
                      onAction: () => {},
                    })
                  }
                >
                  Trigger Toast
                </Button>
              </div>
            </div>
          </section>

          <section className="rounded-[var(--win-radius)] bg-[var(--surface)] border border-[var(--border)] p-5">
            <Tabs
              items={[
                {
                  id: 'empty',
                  label: 'Empty State',
                  content: (
                    <EmptyState
                      title="No speed tests yet"
                      description="Run a diagnostic probe to record download, upload, and latency."
                      actionLabel="Run first test"
                      onAction={() => {}}
                    />
                  ),
                },
                {
                  id: 'error',
                  label: 'Error State',
                  content: (
                    <ErrorState
                      title="Test failed — no connection"
                      message="Unable to reach the probe endpoint."
                      details={'ServiceError {\n  code: "OFFLINE",\n  retryable: true\n}'}
                      onRetry={() => {}}
                    />
                  ),
                },
                {
                  id: 'loading',
                  label: 'Skeleton Loading',
                  content: (
                    <div className="p-4 space-y-3 max-w-md">
                      <Skeleton shape="circle" />
                      <Skeleton shape="block" />
                      <Skeleton shape="line" className="w-2/3" />
                    </div>
                  ),
                },
                {
                  id: 'splash',
                  label: 'Splash Reveal',
                  content: (
                    <div className="space-y-3 pt-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <Segmented<'soren' | '21st'>
                          ariaLabel="Reveal mark variant"
                          value={revealMode}
                          onValueChange={(val) => {
                            setRevealMode(val);
                            setRevealKey((k) => k + 1);
                          }}
                          options={[
                            { value: 'soren', label: 'Soren (GlassIconReveal)' },
                            { value: '21st', label: '21st.dev (GlassReveal21st)' },
                          ]}
                        />
                        <Button size="sm" onClick={() => setRevealKey((k) => k + 1)}>
                          Replay Reveal
                        </Button>
                      </div>
                      {revealMode === 'soren' ? (
                        <LogoReveal
                          key={`soren-${revealKey}`}
                          open={true}
                          forceShow={true}
                          inline={true}
                          animation={settings.animation}
                          glass={settings.glass}
                          onComplete={() => {}}
                        />
                      ) : (
                        <div className="relative w-full h-56 rounded-[var(--radius-md)] border border-[var(--border)] overflow-hidden bg-[var(--bg)]">
                          <GlassReveal21st
                            key={`21st-${revealKey}`}
                            loop={false}
                            look={activeTheme.look}
                            background={activeTheme.tokens.bg}
                            logoColor={accentPair.accent}
                            plateColor={
                              activeTheme.look === 'dark'
                                ? activeTheme.tokens.surface
                                : activeTheme.tokens.bg
                            }
                            tuning={{ present: 1.0, glide: 1.2 }}
                            className="w-full h-full"
                          />
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  id: 'folders',
                  label: 'Glass Folders',
                  content: (
                    <div className="space-y-4 pt-2">
                      <p className="text-xs text-[var(--text-muted)]">
                        Vendored Appendix B GlassFolder showcase (2 of max 4 mounted). Click a
                        folder to open and fan sheets, or press + / ···.
                      </p>
                      <div className="flex flex-wrap items-end justify-center gap-8 py-4 rounded-[var(--radius-md)] bg-[var(--bg)] border border-[var(--border)]">
                        <GlassFolder
                          label="Course Notes"
                          tone="light"
                          art="aurora"
                          seed={3}
                          width={260}
                          appear={!animOff}
                          files={[
                            { name: 'ENG 204 Mechanics', meta: 'MD · 14 KB', art: 'ember' },
                            { name: 'CSC 301 Graphs', meta: 'MD · 22 KB', art: 'dusk' },
                            { name: 'Lab Brief.pdf', meta: 'PDF · 1.2 MB' },
                          ]}
                        />
                        <GlassFolder
                          label="System Logs"
                          meta="Archive · 3 items"
                          tone="dark"
                          art="ember"
                          seed={11}
                          width={260}
                          action="more"
                          labelPlacement="top-left"
                          appear={!animOff}
                          files={[
                            { name: 'Lagos Ping', meta: 'CSV · 120 KB', art: 'verdant' },
                            { name: 'Router Check', meta: 'TXT · 4 KB' },
                            { name: 'Snapshot', meta: 'JSON · 84 KB', art: 'aurora' },
                          ]}
                          menu={[
                            { label: 'Rename' },
                            { label: 'Export JSON' },
                            { label: 'Archive', danger: true },
                          ]}
                        />
                      </div>
                    </div>
                  ),
                },
              ]}
            />
          </section>
        </div>
        <ToastViewport />
      </div>
    </TooltipProvider>
  );
}
