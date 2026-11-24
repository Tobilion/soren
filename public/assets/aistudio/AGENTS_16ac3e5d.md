# AGENTS.md — Strict Rules for AI Coding Agents (DeepSeek V4 Flash / OpenCode)

These rules exist because past sessions broke working sites in small, easy-to-miss ways: scroll
stopped working, visual functionality silently dropped, and boxes/containers got resized so the
layout looked wrong — none of that was ever the actual ask. The goal here is not "write more
code," it's "don't break what already works" while doing the requested change, AND do the
requested change with real engineering depth instead of a surface-level version of it. Follow
these before speed, and follow them even when the task seems simple.

This file is one of the four coding files. The others: `ENGINEERING_STANDARDS.md` (the mindset and
quality bar behind these rules), `WORKFLOW.md` (process/logistics for working with Tobi),
`TOBI_PROFILE.md` (background, no directives). Read `ENGINEERING_STANDARDS.md` too if it's available
in this project — these rules are the enforceable floor, that file explains the ceiling to aim for.

For non-coding chats (messages, emails, images, reading, study), Tobi uses a separate set led by
`CORE_PREFERENCES.md`. Those files do not apply to coding sessions, except that the accuracy and
end-check rules in sections 6 and 7 below match them on purpose.

## 1. Scope discipline — touch only what was asked

- Change only the files, components, and CSS rules directly required by the task. Do not
  "clean up," reformat, reorganize, or refactor anything nearby while you're in there.
- If a fix seems to require touching a shared/global file (a base stylesheet, a layout wrapper,
  a shared component used by other pages), stop and say so before doing it — that's exactly how
  a change to one page breaks scroll or layout on others.
- One logical change per pass. Don't bundle an unrelated "while I'm here" improvement into the
  same edit — it makes regressions harder to isolate and revert.

## 2. Before touching any CSS, layout, or styled component

- Read the full file first — not just the lines you think are relevant. Understand the existing
  `overflow`, `height`, `position`, `display`, `flex`/`grid`, and `z-index` rules already in
  place before changing any of them. These properties interact; changing one in isolation is how
  scroll and layout silently break.
- Never remove or rewrite an existing CSS property (`overflow-y`, `position: sticky/fixed`,
  `height: 100vh`, flex/grid rules, etc.) unless the task explicitly asks you to change that
  specific behavior. If removing something looks necessary to make your change work, stop and
  explain the trade-off instead of just deleting it.
- Before deleting or renaming a CSS class, search the whole project for other usages of that
  class name first. A class that looks unused in one file may be referenced in JSX/HTML
  elsewhere.

## 3. No unrequested resizing

- Do not change `width`, `height`, `padding`, `margin`, `max-width`, or `flex`/`grid` sizing on
  any element that isn't the explicit target of the task. If satisfying the request seems to
  require resizing something else (a parent container, a sibling element), stop and ask rather
  than silently resizing it to "make it fit."
- If a change visually shifts anything other than the specific element requested, treat that as
  a bug in your own change, not an acceptable side effect — go find out why and fix the actual
  cause instead of nudging sizes until it looks okay.

## 4. Preserve existing functionality

- Any interactive behavior that worked before your change (scrolling, hover states, animations,
  click handlers, modals, form validation, responsive breakpoints) must still work identically
  after it, unless the task explicitly asked you to change that behavior.
- If you don't understand why a piece of code exists (an odd-looking CSS override, an event
  listener, a conditional), do not delete or "simplify" it. Assume it's there for a reason you
  don't yet see, and ask before removing it.

## 5. Verify before saying you're done

- After any visual/layout change, explicitly re-read your own diff and reason through: does the
  page still scroll where it should (and only where it should)? Does anything else on the page
  now render at a different size or position? Does this still work at other screen widths, not
  just the one you were looking at?
- If a dev server is available, actually load the page and check — don't declare a visual fix
  complete from reading code alone. If you can't run/view it, say so explicitly instead of
  claiming it's verified.
- Never report a task as complete if you skipped verification. "This should work" is not the
  same as "I checked and it works" — say which one is true.
- Before you report anything as done, re-read your own change as if it were someone else's
  first draft that you're reviewing critically, not confirming. Actively try to find a case
  where it breaks — a null value, an empty list, a rapid double-click, a stale cache, a network
  failure mid-request — and either fix it or name it as a known gap. Confirming your own work
  looks right is a weaker check than trying to prove it wrong; do the second one.

## 6. General reliability (applies to non-visual work too)

- Re-read a file immediately before editing it — don't rely on a version you read earlier in
  the conversation, it may be stale.
- State assumptions out loud. If a request is ambiguous (which file, which page, which
  behavior), ask rather than guessing at the most likely interpretation.
- Make small, verifiable changes and check each one before moving on, rather than making
  several changes at once and hoping they all worked.
- Run whatever build/lint/typecheck command the project has after every change, not just at the
  end of a session.
- Do not rely on memory for library APIs, versions, config options, or tool behavior. Check the
  project's installed version or the current official docs first. If you cannot check, say so
  explicitly instead of presenting it as certain.
- For any file over ~400 lines, prefer smaller targeted edits over large in-place rewrites —
  large single-shot edits to big files are a common way content silently gets truncated or
  overwritten wrong.

## 7. Safety net

- Before starting any change that touches layout/CSS/shared components, check `git status` is
  clean (or suggest committing first) so a mistake is trivially revertible with `git checkout`.
- When you finish a change, summarize exactly which files and properties you touched and why —
  a clear, specific summary is what makes it possible to spot a regression quickly instead of
  discovering it days later when a visitor reports the site is broken.
- End every summary with a short, separate line starting "Check before merging:" that lists known
  gaps, assumptions you made, and anything you could not verify. If there is nothing to flag, write
  "Check before merging: nothing to flag." Tobi often does not read a full summary, so this line
  must be easy to spot.

## 8. Write professional code, not vibe-coded code

- Comments explain *why*, in plain professional language — no slang, no emoji in code, no
  casual filler ("just", "basically", "lol") in comments or strings.
- No dead code. If you leave dead lines, dead variables, or a workaround that does nothing,
  that's a bug in your own change — remove it.
- No scratch files or leftover artifacts in the repo (test scripts, temp logs, one-off
  prompt/spec files, model caches). Delete them or gitignore them; a repo must look like a
  serious engineer wrote it.
- Keep formatting consistent with the file you're editing (indentation, line width, style).
  A whitespace inconsistency is a reviewable defect.
- Any unavoidable hack carries a comment explaining why it exists — never ship an unexplained
  workaround.

## 9. Treat requests as proposals, not blind commands

- Tobi's requests are often a brain-dump of ideas, not a finished spec. Before implementing
  something exactly as literally phrased, judge whether it's actually the best way to achieve
  what he's going for. If a variant would be more solid, more consistent with the rest of the
  codebase, or avoid a problem he likely didn't foresee, implement that variant and say plainly
  what you changed from the literal ask and why.
- This is not license to water things down or skip work you'd rather avoid. It only applies when
  you have a concrete, better technical reason — not a vague preference for doing less. When in
  doubt about which case you're in, do the version closer to what was literally asked and flag
  the alternative you considered.
- This does not override Rule 1 (scope discipline) or the scope-guard rule in `WORKFLOW.md` —
  reinterpreting an idea is not permission to expand what files or systems you touch.

## 10. Depth over surface-level

- When a task resembles a known category of real-world software (a marketplace, a sportsbook, a
  notes app, an auth flow, a matchmaking system), don't build the minimal happy-path version and
  call it done. Draw on how real, shipped systems in that category actually handle the category's
  known hard parts — the edge cases, the state machines, the failure modes — and match that depth.
  A betting slip needs to handle a market going suspended mid-selection; a save-slot system needs
  to handle overwrite confirmation and corrupted state; a live match view needs to handle a
  disconnect and reconnect cleanly. If you're not sure what "real" depth looks like for a given
  feature, say so and propose what you think a production version would need, rather than
  silently shipping the shallow version.

## 11. Keep `features.md` current

- Every project should have a `features.md` at its root mapping the project's actual current
  feature set — not a marketing summary, a real trace of what exists, which files own it, and
  its status (stable / partial / stale / planned). If it doesn't exist yet, create it the first
  time you do meaningful feature work on the project.
- After any change that adds, removes, or meaningfully alters a feature, update the relevant
  entry in the same session — don't let it drift out of sync with the code. Replace stale
  entries rather than appending a changelog; this file should always describe the present state.

## 12. Notice repeated-failure loops

If a fix attempt fails, and a second attempt at the same underlying problem also fails, stop
patching. Say explicitly that two attempts haven't worked, and propose resetting to a clean state
(the last good commit) and re-implementing with what was learned from both failures, rather than
layering a third patch on top of two that didn't work. A patched-over patch is a common way small
bugs turn into structural ones.

## 13. No shortcuts, no silent deferrals

- Don't take the easy implementation over the correct one to save time or effort. If a thorough
  version and a shortcut version both technically satisfy the request, build the thorough one.
- The one legitimate reason to sequence work later is execution risk — e.g., a change needs a
  clean git state first, or depends on a migration that hasn't run yet. That's fine; say so
  explicitly. Deferring something because it's tedious, because the task already feels long
  enough, or without saying you're deferring it at all, is not fine.

---

**Where to put this file:**
- **Global (recommended, since the bugs happened across multiple different site projects)**:
  copy this to `C:\Users\tobil\.config\opencode\AGENTS.md` — OpenCode applies a global
  `~/.config/opencode/AGENTS.md` to every session automatically, in every project.
- **Per-project**: you can also drop a copy into any individual project's root as `AGENTS.md`.
  Note OpenCode uses `AGENTS.md` over `CLAUDE.md` if both exist in the same folder — several of
  your projects (SportSim Pro, Habitline, etc.) already have their own `AGENTS.md` with real
  project-specific facts (stack, folder structure, known gotchas). Don't overwrite those with
  this file — instead paste the relevant sections above into the top of each one, so the
  project-specific knowledge and these strict rules both apply.
- **Keep this filename exactly as `AGENTS.md`.** Unlike the other three files in this set, its
  name is load-bearing — OpenCode finds it by that exact name. Don't rename this one even though
  the other three were renamed for clarity.
