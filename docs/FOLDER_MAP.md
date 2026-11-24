# Soren — Real Repository Folder Map

Generated directly from the actual Stage A repository tree (`src/`, `docs/`, `scripts/`).

```text
.
├── docs/
│   ├── AGENTS.md
│   ├── ARCHITECTURE.md
│   ├── CHANGELOG.md
│   ├── CSP_NOTES.md
│   ├── DECISIONS.md
│   ├── FOLDER_MAP.md
│   ├── MOCK_DATA.md
│   ├── MODULE_CONTRACT.md
│   ├── PERF_NOTES.md
│   ├── SERVICE_SWAP_GUIDE.md
│   └── TOKENS.md
├── scripts/
│   ├── check-boundaries.mjs
│   └── e2e/
│       ├── _chromeHelper.mjs
│       ├── chrome-corrupt-storage.mjs
│       ├── chrome-hitarea-narrow.mjs
│       ├── chrome-interactions-rtl.mjs
│       ├── chrome-phase5-stub-swap.mjs
│       ├── chrome-styles.mjs
│       ├── chrome-viewport-matrix.mjs
│       └── verify-soren.mjs
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── contract/
    │   ├── app.ts
    │   ├── chrome.ts
    │   ├── index.ts
    │   ├── layout.ts
    │   ├── permissions.ts
    │   ├── result.ts
    │   ├── services.ts
    │   └── theme.ts
    ├── core/
    │   ├── clock.ts
    │   ├── commandMatcher.ts
    │   ├── commands.ts
    │   ├── eventBus.ts
    │   ├── paths.ts
    │   ├── projectSlotResolver.ts
    │   ├── registry.ts
    │   ├── safety.ts
    │   ├── shortcutDefaults.ts
    │   ├── shortcuts.ts
    │   ├── storage.ts
    │   ├── windowCloseGuard.ts
    │   ├── __tests__/
    │   │   ├── brain.test.ts
    │   │   └── registry.test.ts
    │   ├── scenes/
    │   │   └── sceneStore.ts
    │   ├── scheduler/
    │   │   ├── dispatchReminder.ts
    │   │   ├── scheduler.ts
    │   │   └── __tests__/
    │   │       └── scheduler.test.ts
    │   ├── search/
    │   │   └── searchIndex.ts
    │   ├── skills/
    │   │   ├── askRouter.ts
    │   │   ├── safeCalc.ts
    │   │   ├── skillRegistry.ts
    │   │   ├── starterSkills.ts
    │   │   └── __tests__/
    │   │       └── skills.test.ts
    │   └── study/
    │       ├── linkableEntities.ts
    │       └── studyStatsProvider.ts
    ├── gallery/
    │   └── GalleryPage.tsx
    ├── lib/
    │   └── utils.ts
    ├── modules/
    │   ├── registerAll.ts
    │   ├── console/
    │   │   ├── HistorySidebar.tsx
    │   │   ├── OutputPanel.tsx
    │   │   ├── RiskPlanCard.tsx
    │   │   ├── Window.tsx
    │   │   ├── consoleRuntime.ts
    │   │   ├── manifest.ts
    │   │   ├── __tests__/
    │   │   │   └── console.test.ts
    │   │   └── logic/
    │   │       ├── ansi.ts
    │   │       ├── matcher.ts
    │   │       ├── redact.ts
    │   │       └── risk.ts
    │   ├── flashcards/
    │   │   ├── FlashcardsLibraryPane.tsx
    │   │   ├── FlashcardsModals.tsx
    │   │   ├── FlashcardsReviewStage.tsx
    │   │   ├── FlashcardsWidget.tsx
    │   │   ├── Window.tsx
    │   │   ├── flashcardsStore.ts
    │   │   ├── manifest.ts
    │   │   ├── __tests__/
    │   │   │   ├── csv.test.ts
    │   │   │   ├── sm2.test.ts
    │   │   │   └── treeStats.test.ts
    │   │   └── logic/
    │   │       ├── csv.ts
    │   │       ├── markdown.ts
    │   │       ├── reviewTransitions.ts
    │   │       ├── session.ts
    │   │       ├── sm2.ts
    │   │       ├── stats.ts
    │   │       └── tree.ts
    │   ├── focus/
    │   │   ├── FocusScreenOverlay.tsx
    │   │   ├── FocusWidget.tsx
    │   │   ├── Window.tsx
    │   │   └── manifest.ts
    │   ├── network/
    │   │   ├── LatencySparkline.tsx
    │   │   ├── LogTab.tsx
    │   │   ├── MeasureTab.tsx
    │   │   ├── OutagesTab.tsx
    │   │   ├── SettingsTab.tsx
    │   │   ├── TrendsTab.tsx
    │   │   ├── UptimeHeatmap.tsx
    │   │   ├── Window.tsx
    │   │   ├── manifest.ts
    │   │   ├── networkRuntime.ts
    │   │   ├── __tests__/
    │   │   │   └── network.test.ts
    │   │   └── logic/
    │   │       ├── outageTracker.ts
    │   │       └── units.ts
    │   ├── notes/
    │   │   ├── NotesContextMenu.tsx
    │   │   ├── NotesEditorPane.tsx
    │   │   ├── NotesEditorParts.tsx
    │   │   ├── NotesFolderTree.tsx
    │   │   ├── NotesFoldersOverview.tsx
    │   │   ├── NotesListPane.tsx
    │   │   ├── NotesListRow.tsx
    │   │   ├── NotesWindowChrome.tsx
    │   │   ├── Widget.tsx
    │   │   ├── Window.tsx
    │   │   ├── manifest.ts
    │   │   ├── notesStore.ts
    │   │   ├── notesStoreTypes.ts
    │   │   ├── notesSyncHelpers.ts
    │   │   ├── __tests__/
    │   │   │   └── notesLogic.test.ts
    │   │   └── logic/
    │   │       ├── index.ts
    │   │       ├── markdown.ts
    │   │       ├── notesHelpers.ts
    │   │       ├── notesMutations.ts
    │   │       ├── notesSearch.ts
    │   │       └── wikilinks.ts
    │   ├── reminders/
    │   │   ├── CalendarDayPanel.tsx
    │   │   ├── CalendarViews.tsx
    │   │   ├── CalendarWeekAgenda.tsx
    │   │   ├── ReminderFormPane.tsx
    │   │   ├── ReminderRow.tsx
    │   │   ├── RemindersParts.tsx
    │   │   ├── Widget.tsx
    │   │   ├── Window.tsx
    │   │   ├── manifest.ts
    │   │   ├── remindersStore.ts
    │   │   ├── remindersSyncHelpers.ts
    │   │   ├── __tests__/
    │   │   │   ├── calendar.test.ts
    │   │   │   └── parseWhen.test.ts
    │   │   └── logic/
    │   │       ├── calendar.ts
    │   │       ├── grouping.ts
    │   │       ├── index.ts
    │   │       └── parseWhen.ts
    │   ├── settings/
    │   │   ├── AboutPage.tsx
    │   │   ├── AppearancePage.tsx
    │   │   ├── BackupPage.tsx
    │   │   ├── DailyAppMockSection.tsx
    │   │   ├── DeveloperPage.tsx
    │   │   ├── DockEditorSection.tsx
    │   │   ├── FocusSettingsPage.tsx
    │   │   ├── HomeSettingsSection.tsx
    │   │   ├── LayoutPage.tsx
    │   │   ├── NetworkConsoleMockSection.tsx
    │   │   ├── NotificationsPage.tsx
    │   │   ├── SceneActionEditor.tsx
    │   │   ├── ShortcutsPage.tsx
    │   │   ├── StubPage.tsx
    │   │   ├── Widget.tsx
    │   │   ├── Window.tsx
    │   │   ├── WindowsPage.tsx
    │   │   └── manifest.ts
    │   └── toolbox/
    │       ├── Window.tsx
    │       ├── manifest.ts
    │       └── toolboxStore.ts
    ├── services/
    │   ├── index.ts
    │   ├── command/
    │   │   └── command.mock.ts
    │   ├── console/
    │   │   ├── console.mock.ts
    │   │   └── console.types.ts
    │   ├── flashcards/
    │   │   ├── flashcards.mock.ts
    │   │   └── flashcards.types.ts
    │   ├── focus/
    │   │   ├── focus.mock.ts
    │   │   ├── focus.types.ts
    │   │   ├── focusMath.ts
    │   │   ├── focusRuntime.ts
    │   │   ├── timersRuntime.ts
    │   │   └── __tests__/
    │   │       └── focusTimers.test.ts
    │   ├── mockControls/
    │   │   ├── mockControls.store.ts
    │   │   └── mockControls.types.ts
    │   ├── network/
    │   │   ├── network.mock.ts
    │   │   ├── network.types.ts
    │   │   ├── networkPulse.mock.ts
    │   │   ├── networkPulse.types.ts
    │   │   ├── networkSeed.ts
    │   │   ├── outageTracker.ts
    │   │   └── speedTestRunner.ts
    │   ├── notes/
    │   │   ├── notes.mock.ts
    │   │   ├── notes.types.ts
    │   │   └── notesQuick.mock.ts
    │   ├── platform/
    │   │   ├── platform.mock.ts
    │   │   └── platform.types.ts
    │   ├── projects/
    │   │   └── projects.mock.ts
    │   ├── reminders/
    │   │   ├── reminders.mock.ts
    │   │   └── reminders.types.ts
    │   ├── search/
    │   │   └── searchProviders.mock.ts
    │   ├── storage/
    │   │   ├── storage.mock.ts
    │   │   ├── storage.types.ts
    │   │   └── __tests__/
    │   │       └── storage.mock.test.ts
    │   └── suggestions/
    │       └── homeSuggestions.mock.ts
    ├── shell/
    │   ├── brand/
    │   │   └── soren-mark.svg.ts
    │   ├── chrome/
    │   │   ├── ChromeCaptionButtons.tsx
    │   │   ├── ChromeSvgGlyph.tsx
    │   │   ├── WindowChrome.tsx
    │   │   ├── chromeStyles.ts
    │   │   ├── windowSettingsStore.ts
    │   │   └── __tests__/
    │   │       └── chrome.test.ts
    │   ├── CommandPalette/
    │   │   ├── CommandPalette.tsx
    │   │   └── PaletteParts.tsx
    │   ├── Desk/
    │   │   ├── Desktop.tsx
    │   │   ├── Dock.tsx
    │   │   ├── TopBar.tsx
    │   │   ├── WindowFrame.tsx
    │   │   ├── WindowManager.tsx
    │   │   ├── dockKeyboard.ts
    │   │   ├── dockStore.ts
    │   │   └── __tests__/
    │   │       └── dock.test.ts
    │   ├── Home/
    │   │   ├── AnswerCardList.tsx
    │   │   ├── AskBar.tsx
    │   │   ├── HomeLayer.tsx
    │   │   ├── RiskConfirmCard.tsx
    │   │   ├── greetings.ts
    │   │   ├── homeCanvasHelpers.ts
    │   │   ├── homeTelemetryStore.ts
    │   │   ├── particleEngine.ts
    │   │   ├── useHomeParticleLoop.ts
    │   │   └── __tests__/
    │   │       └── particleEngine.test.ts
    │   ├── layout/
    │   │   ├── canvasInsets.ts
    │   │   ├── layoutMath.ts
    │   │   ├── layoutStore.ts
    │   │   ├── workspaceActions.ts
    │   │   ├── workspaceMutations.ts
    │   │   ├── workspacePersistence.ts
    │   │   ├── workspaceSeeds.ts
    │   │   └── __tests__/
    │   │       ├── layoutMath.test.ts
    │   │       └── lifecycle.test.ts
    │   ├── Notifications/
    │   │   ├── NotificationCenter.tsx
    │   │   └── notificationStore.ts
    │   ├── shortcuts/
    │   │   └── shortcutStore.ts
    │   ├── Splash/
    │   │   ├── LogoReveal.tsx
    │   │   └── __tests__/
    │   │       └── LogoReveal.test.ts
    │   └── theme/
    │       ├── ThemeEngine.ts
    │       ├── contrast.ts
    │       ├── presets.ts
    │       ├── themeStore.ts
    │       └── __tests__/
    │           └── contrast.test.ts
    ├── tools/
    │   ├── registerTools.ts
    │   ├── __tests__/
    │   │   └── tools.test.ts
    │   ├── base64-url/
    │   │   ├── Base64UrlTool.tsx
    │   │   └── logic.ts
    │   ├── calculator/
    │   │   ├── CalculatorTool.tsx
    │   │   └── logic.ts
    │   ├── color-picker/
    │   │   ├── ColorPickerTool.tsx
    │   │   └── logic.ts
    │   ├── json-tool/
    │   │   ├── JsonTool.tsx
    │   │   └── logic.ts
    │   ├── pomodoro/
    │   │   └── PomodoroTool.tsx
    │   ├── regex-tester/
    │   │   ├── RegexTesterTool.tsx
    │   │   ├── logic.ts
    │   │   └── regexWorker.ts
    │   ├── shared/
    │   │   └── useToolHistory.ts
    │   ├── timer/
    │   │   └── TimerTool.tsx
    │   └── unit-converter/
    │       ├── UnitConverterTool.tsx
    │       └── logic.ts
    ├── ui/
    │   ├── DialGauge.tsx
    │   ├── FolderCard.tsx
    │   ├── icons.tsx
    │   ├── motion.ts
    │   ├── themes.json
    │   ├── tokens.css
    │   └── primitives/
    │       ├── Badge.tsx
    │       ├── Button.tsx
    │       ├── Dialog.tsx
    │       ├── EmptyState.tsx
    │       ├── ErrorState.tsx
    │       ├── IconButton.tsx
    │       ├── Input.tsx
    │       ├── Kbd.tsx
    │       ├── Menu.tsx
    │       ├── Segmented.tsx
    │       ├── Skeleton.tsx
    │       ├── Slider.tsx
    │       ├── Tabs.tsx
    │       ├── Toast.tsx
    │       ├── Toggle.tsx
    │       ├── Tooltip.tsx
    │       └── index.ts
    └── vendor/
        ├── glass-folder-cards.tsx
        └── liquid-glass-logo-reveal.tsx
```

Non-vendor TypeScript metrics verified at freeze: 37,577 total LOC across `src/` (excluding `src/vendor/`); largest non-vendor file is `src/modules/reminders/remindersStore.ts` at 397 lines (all under 400 lines).
