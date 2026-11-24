# SOREN — Phase 4 split (4A to 4D) + friend feedback scoped

## How to use (for Tobi, not for Gemini)
1. Finish Phase 3.5 first: scripts 2, 3 and 4, then the short audit. (Message templates are in PART 0.)
2. Paste the phases in this order, one at a time, each followed by an audit: **4A, 4B, 4C, 4D**. Attach the images named at the top of each.
3. Phase 4 from the master prompt was too big for one run, and your cancellations show the limit. Adding your friend's four ideas would have made it worse, so it is now four smaller phases.

## What your friend's feedback means

| Feedback | What it really means | Where it goes |
|---|---|---|
| "Focus mode to track what you're doing as sort of time" | Focus sessions you start (with a label, optionally linked to a course, project or note), a time log, and a quiet "focus" behaviour while one runs | **4C** |
| "Add timer" | A Timer & Stopwatch tool (several named countdowns, laps). It shares one engine with Pomodoro | **4C** |
| "Add calculator as an app" | The calculator already exists as a Tool. The change: any Tool can be **pinned to the dock** and open as its own window without the Toolbox around it. Calculator is pinned by default | **4B** |
| "Reminders calendar view you can select" | A Month / Week / Agenda calendar inside Reminders; click a day to see or add reminders | **4D** |

**Honest limit:** "track what you're doing" can also mean automatic tracking of which apps you use. That needs OS-level window monitoring and permissions, and it raises privacy questions. It is NOT in scope. Soren tracks the sessions you start plus activity inside Soren.

---

# PART 0 — Messages to send now (Phase 3.5 wrap-up)

**Status check (paste if you want a fresh full status):**
```
STATUS CHECK ONLY. Do not write or change any code, and do not run any command that takes longer than 60 seconds.
Give me one table covering all work so far. For each row: DONE / PARTIAL / NOT STARTED / NOT RUN, the method (RAN, MEASURED or READ), and one line of evidence.
Rows:
1. Each Phase 3 acceptance item
2. Phase 3.5 follow-ups F1 to F5
3. Each Phase 3.5 Window Style acceptance item
4. Phase 3.5 E2E scripts 1 to 4
5. Phase 4: confirm NOT STARTED and list any Phase 4 files that already exist
6. Everything marked NOT RUN that is waiting on Tobi
Then give the single next action. STOP.
```

**Next script (repeat for N = 2, 3, 4):**
```
Run script 2 only (chrome-hitarea-narrow.mjs). Same rules: at most 45 seconds, `timeout 90`, SOREN_E2E_IDLE_MS=5000, no idle waits, retry at most once. Report in the usual format. STOP.
```

---

# PHASE 4A — FLASHCARDS (attach image 07)

Execute the **Flashcards half** of Phase 4 from the master prompt. The Toolbox and its tools are NOT in this phase. Use these corrections, which override the master prompt where they differ:

1. **Data model:** a hierarchical collection tree, not flat decks. Nodes have `id`, `parentId`, `kind` (`year | semester | course | topic`) and `name`. Cards belong to a `topic`. The UI supports using only some levels (for example only topics). Breadcrumbs, and create, rename, delete and move at every level. Reason: Stage B imports Tobi's StudyFlash data, which has this hierarchy.
2. **Ratings:** four buttons Again / Hard / Good / Easy, stored as 0 to 3. The mapping to SM-2 quality lives in ONE constant table `RATING_TO_QUALITY`, marked `RECONCILE_WITH_STUDYFLASH`. Do not claim parity with StudyFlash.
3. **Leech threshold default is 5** failed reviews ("Again" count), configurable (the master prompt's 8 is overridden). A flagged card can be suspended.
4. **Mastery:** at least 3 successful repetitions and an interval of at least 21 days. Show mastery bars per course.
5. **Session builder:** scope (year, semester, course or topic), size cap, **cram mode** (ignore due dates, persist nothing), **leeches only**. The next-interval preview on each rating button is computed without persisting, the same online, offline and in cram mode.
6. **Streak and heatmap (reads focus data through a core interface, which arrives in 4C):** a day counts toward the streak if reviews ≥ 1 OR focus minutes ≥ 10. In 4A the focus input is an empty provider. The heatmap shows 26 weeks; each day's level (0 to 4) is `reviews + focusMinutes / 25`, bucketed.
7. **Export:** CSV plus Anki-importable TSV (Front, Back, tab-separated). Import CSV with a validation report that lists bad row numbers.
8. **One SM-2 implementation** in one pure module. Include a table of at least 20 input and expected-output cases and the property tests (interval never decreases on Good or Easy; ease factor never below 1.3). Document the exact variant in `docs/`.
9. Review screen per image 07: 3D flip (transform only), rating buttons with intervals, keyboard (Space flips, 1 to 4 rate), undo last rating, progress bar, session summary.
10. Empty, loading and error states for every screen (image 10 pattern). Keep mocks simple. No cross-tab leases or conflict machinery.

**Not in this phase:** importing real StudyFlash data, the Toolbox, Focus/Pomodoro, calendar.

**Accept:**
- [ ] SM-2 case table passes (printed).
- [ ] Leeches flag at 5; suspending removes the card from the queue.
- [ ] Cram mode persists nothing (prove with a before/after storage diff).
- [ ] CSV import rejects bad rows with row numbers and imports the rest only after the user confirms.
- [ ] Hierarchy: create all four levels, move a topic between courses, delete a course (cards handled with a clear confirm).
- [ ] 10,000-card list stays smooth (virtualized) and a review session starts in under 300 ms.
- [ ] Keyboard-only review run works.
- [ ] No raw colours; Cream, Graphite and Midnight all legible.

End with the Output protocol. STOP.

---

# PHASE 4B — TOOLBOX, TOOLS, PIN TO DOCK (attach images 10 and 02)

Execute the **Toolbox half** of Phase 4 from the master prompt, with these changes.

**Tools in this phase (6):** Calculator (standard, scientific, programmer; expression parser, NOT `eval`; history tape), Unit converter, JSON tool, Base64/URL, Regex tester (Worker timeout guard), Color picker. **Pomodoro moves to 4C.** Register stable ids: `calculator`, `unit-converter`, `json-tool`, `base64-url`, `regex-tester`, `color-picker`. Update the reminder-id migration so legacy `json-formatter` becomes `json-tool`, `regex-tester` stays, `color-contrast` becomes `color-picker`, and `timer` becomes `timer` (a Timer tool arrives in 4C, so unknown ids degrade gracefully until then).

**New: pin a tool to the dock.**
1. A tool card has a menu: Open, Pop out, Pin to dock / Unpin, Favorite. Pinning adds the tool to the dock.
2. A pinned tool opens **in its own window** (singleton: focus the existing one) using the tool's own default and minimum size, with no Toolbox around it. It uses the same pop-out mechanism and persists in the layout.
3. **Calculator is pinned by default** with a default window of about 340×520 and a minimum of 300×420.
4. Tool manifests declare `defaultSize`, `minSize` and `pinnable: true`.

**New: Dock editor (Settings → Layout → Dock).**
- A list of dock items (Apps and pinned tools) with drag-to-reorder AND Up/Down buttons for keyboard use, plus show/hide toggles. Home stays first. Settings can be hidden.
- Order and visibility are stored as data in the layout (not per workspace).
- Show at most 9 items; the rest go in an overflow "…" popover. A running App is always visible, even if hidden.
- Unknown ids in saved data are dropped; new Apps are appended; Reset to default.
- Dock keyboard: arrow keys between items, Enter opens, Shift+F10 opens the item menu (Open, Unpin or Hide).

**Not in this phase:** Pomodoro, Timer, Focus, new tools beyond the six, OCR, file tools.

**Accept:**
- [ ] Each of the 6 tools: history (last 20, persisted), copy, empty and error states, keyboard path, unit tests for pure logic.
- [ ] Calculator never uses `eval` or `Function`; `0.1+0.2` shows sanely; divide by zero shows an error state, not NaN.
- [ ] Regex tester survives `(a+)+$` on a long string without freezing the UI.
- [ ] Pin and unpin works; a pinned calculator opens as its own window; the layout persists across reload.
- [ ] Dock editor: reorder by mouse and by keyboard, hide, overflow at 12 items, reset, unknown-id cleanup (unit-tested).
- [ ] The reminder action list shows the 6 tools from the registry. A reminder to open the calculator works.
- [ ] No file over 400 lines; no new dependencies.

End with the Output protocol. STOP.

---

# PHASE 4C — FOCUS & TIMERS (no new image; reuse tokens)

**Goal.** One time engine used by three things: a Focus session log ("what am I doing, for how long"), Pomodoro, and Timer & Stopwatch. Nothing is tracked automatically; the user starts sessions.

**Build:**

1. **`FocusService`** (interface in `contract/`, mock in `services/`, backed by `StorageService` and an injectable clock).
   - `FocusSession { id, label, kind: 'work' | 'break' | 'stopwatch', link?: { type: 'course' | 'topic' | 'project' | 'note', id }, plannedMs?, startedAt, endedAt?, pausedMs, state }`.
   - Time is always computed from timestamps, never from ticking counters, so it survives reload and sleep.
   - One active session at a time. Start, pause, resume, stop, discard. Starting while another is active asks to switch (the current one is saved).
   - If Soren was closed or the computer slept past the planned end, show "Session ended while you were away: keep N minutes or discard?" Never count silently. A session cap of 12 hours prompts.
   - Emits `focus.started`, `focus.paused`, `focus.resumed`, `focus.ended` on the event bus. Scenes can start a session (Study mode starts one labelled "Study").
2. **Linkable entities.** Apps register entities that can be linked (courses and topics from Flashcards, mock projects, notes) through a core registry. The Focus App reads only that registry and never imports other Apps. Deleting a linked entity keeps the session and shows "(deleted)".
3. **Focus App** (dock icon) with:
   - A Start panel: label input with recent-label suggestions, an optional link picker, a mode (stopwatch, timed block, Pomodoro).
   - Today: total time and a session list (edit label, delete).
   - Week: bars per day. By label: a breakdown.
   - CSV export. Empty, loading and error states. A compact widget.
4. **Focus mode behaviours** (Settings → Focus, all optional and persisted): do-not-disturb while focusing (default on; toasts are suppressed except reminders marked High priority and timer alarms; suppressed items still land in the notification center), dim other windows, and a minimal full-canvas **Focus screen** (big time, label, pause and stop; Esc closes the screen, not the session).
5. **TopBar badge** shows the active label and elapsed or remaining time. Reuse the existing Study-mode timer badge; do not create a second one. Clicking it opens the Focus App.
6. **Pomodoro tool** (focus 25, break 5, long break 15 after 4; all configurable; auto-start next is a toggle) built on `FocusService`.
7. **Timer & Stopwatch tool.**
   - Up to 10 named countdown timers, presets (5, 10, 15, 25 minutes), rename, pause, resume, remove.
   - Each timer is a one-shot job in `core/scheduler`, so it fires correctly even when its window is minimized (the UI itself does not tick while hidden).
   - The alarm is a synthesized chime (WebAudio, no audio files), repeating up to 30 seconds until dismissed, plus a toast and a notification-center entry.
   - Stopwatch with laps. Everything persists by timestamps.
8. **Streak hook.** The Flashcards streak provider from 4A now reads daily focus minutes through a core interface (a day counts at 10 minutes or more).
9. Tool ids `pomodoro` and `timer`. The migration maps legacy `timer` to `timer`.

**Edge cases to handle explicitly:** two timers firing in the same second; the clock moving backward or forward; a stop under 1 minute (offer to discard); very long, emoji or RTL labels; 10,000 sessions (virtualized list, per-day aggregates memoized); the same label spelled differently; a session crossing midnight (split by day in stats); a reload during a pause.

**Not in this phase:** automatic or window tracking, idle detection, calendar sync, cloud sync, productivity scores or gamification beyond totals.

**Accept:**
- [ ] A session survives a reload and a simulated 2-hour sleep gap, with the "while you were away" prompt.
- [ ] A timer fires on time while its window is minimized (fake clock test).
- [ ] Focus do-not-disturb suppresses toasts but High-priority reminders and alarms still come through.
- [ ] Stats are correct across midnight (test table).
- [ ] The Flashcards streak counts a day with 10 or more focus minutes.
- [ ] Exactly one TopBar badge; one time engine (grep shows no second timer implementation).
- [ ] Empty, loading and error states; keyboard-only start, pause and stop.

End with the Output protocol. STOP.

---

# PHASE 4D — REMINDERS CALENDAR VIEW (attach image 05, plus an optional new calendar mockup)

**Goal.** Reminders gets a calendar you can select dates in. The List view stays. A toggle switches views.

**Build:**
1. **View switch:** List | Month | Week | Agenda. The choice persists. Today button. Week start is a setting (default Monday).
2. **Month:** a 6×7 grid with day numbers, today highlighted, the selected day highlighted, the current-month days stronger than the overflow days, and up to 3 reminder chips per day with "+N more". Overdue items are tinted, completed items struck through, and repeating items show a repeat glyph.
3. **Selecting a day** opens the day's reminders in a side or bottom panel with a "New reminder on this day" button that pre-fills the date (the quick-add parser still works).
4. **Week:** 7 day columns with items sorted by time. No hourly grid.
5. **Agenda:** a chronological list grouped by day for the next 30 days.
6. **Repeating reminders** show every occurrence in the visible range (`occurrencesInRange`) with a cap of 500 per view and a "…more" indicator.
7. **Drag a one-time reminder to another day to reschedule it** (time of day kept), with a keyboard alternative: a "Move to…" action with a date picker. Repeating reminders are not draggable (tooltip: edit in the form).
8. **Keyboard and accessibility:** `role="grid"`; arrow keys move between days; PageUp and PageDown change month; `T` jumps to today; Enter selects; every cell has an `aria-label` such as "Tuesday 12 March, 3 reminders". Live-region announcements on change.
9. Pure logic in `logic/`, unit-tested: `buildMonthGrid`, `occurrencesInRange`, `bucketByDay`, `moveToDay`.
10. Empty, loading and error states. A compact widget shows today and the next 3 reminders. Reuse the existing date library; no new dependency.

**Not in this phase:** ICS import or export, external calendar sync, timezone selector, multi-day events, hourly time grid, dragging repeating items.

**Accept:**
- [ ] Month grid correct for February 2028 (leap year) and months starting on each weekday, for both week-start settings (test table printed).
- [ ] `occurrencesInRange` correct for Jan 31 monthly, daily across 6 weeks, weekdays and custom intervals, with the 500 cap enforced.
- [ ] Select a day, add a reminder from it, see it appear in all three views and in List.
- [ ] Drag reschedule works and is undoable; the keyboard "Move to…" works.
- [ ] A keyboard-only run through the whole grid.
- [ ] 5,000 reminders: month view renders in under 100 ms (print the number).
- [ ] Cream, Graphite and Midnight legible; no raw colours; no file over 400 lines.

End with the Output protocol. STOP.
