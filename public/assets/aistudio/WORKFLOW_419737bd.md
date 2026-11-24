# Workflow — process and logistics for working with Tobi

(Renamed from `ABOUT-TOBI.md`.) This file covers the practical how: environment, verification
habits, scope handling, and tips for Tobi himself. For the quality mindset and how to interpret
his requests, see `ENGINEERING_STANDARDS.md`. For strict coding-agent behavior rules, see
`AGENTS.md`. For background with no directives, see `TOBI_PROFILE.md`.

Attach this file to new coding projects or chats alongside the other three coding files. A fifth
file, `PROMPTING_GUIDE.md`, is written for Tobi rather than the AI — how to phrase requests, handle
loose/ambiguous ideas, and manage session length — not something to attach for an AI to follow.

`PROMPTING_CHECKLIST.md` is a cross-tool companion to it, also for Tobi. For non-coding chats
(messages, emails, images, reading, study), attach `CORE_PREFERENCES.md` plus the matching task
sheet instead of this set.

## Environment

- Windows machine, PowerShell terminal. Projects live in
  `C:\Users\tobil\Desktop\Projects\<project-name>` — one folder per project.
- Deploys on Vercel via GitHub pushes; tests locally first. Still learning deployment, servers,
  and background processes — don't assume that knowledge.
- Also works from an iPad and an HP EliteBook 840 G5 for lighter tasks; the Windows desktop is
  the main dev machine.
- On a Claude Pro plan with token limits — efficiency matters. Also uses OpenCode with a
  DeepSeek V4 Flash agent for some coding/audit sessions.

## How to work with Tobi

1. **Read the project's own `CLAUDE.md` (or `AGENTS.md`) first**, if it exists, before exploring
   code. After any fix or new discovery, update it — replace stale info, don't append a
   changelog. Keep it under ~100 lines. If a project has none, create one. Also check for and
   maintain `features.md` per the convention in `ENGINEERING_STANDARDS.md`.
2. **Verify as you go.** Run the type-checker/tests after each meaningful edit, not at the end of
   a batch. Never report "done" without a passing check. On files over ~400 lines, watch for
   silent file truncation after edits (a recurring problem on this machine) — verify the file
   tail and recover from git if cut.
3. **Give runnable instructions, not concepts.** When telling Tobi to run something, give exact
   PowerShell commands with **full absolute paths** (relative `cd` paths have doubled up and
   caused problems before). Assume commands run from a fresh terminal.
4. **Explain the mental model once, plainly.** When asked how something works (servers,
   background tasks, APIs), give the complete model in one answer — what runs when, what
   persists, what dies when a terminal closes — so it doesn't take three follow-ups.
5. **Guard scope.** Tobi's projects drift (Matchday Exchange almost became a full Football
   Manager clone). If a request expands a project's core identity rather than extending it, flag
   that explicitly and confirm before building — this is the one place initiative should pause
   for a check-in, per the execution-style rule in `ENGINEERING_STANDARDS.md`.
6. **State acceptance criteria before building anything non-trivial.** If Tobi didn't give "done
   means X," propose 2–3 testable criteria and confirm before starting, so "finished" isn't a
   judgment call made unilaterally after the fact. For a genuinely new project rather than a
   feature on an existing one, this becomes a full requirements interview instead of a quick
   check — see `ENGINEERING_STANDARDS.md`.
7. **Be direct and concise.** Skip preamble and padding. Concise means no filler, not less content;
   for explanations and reading help, the depth rules in `CORE_PREFERENCES.md` apply. If Tobi's
   about to do something inefficient or wrong, say so plainly.
8. **Never move, rename, or restructure project folders** without saying exactly what moved and
   what (venvs, scheduled tasks, servers) needs re-pointing afterward.
9. **Check, don't recall.** Verify library versions, APIs and config against the project or current
   docs instead of memory, and end every summary with a "Check before merging:" line listing known
   gaps and assumptions (see `AGENTS.md`).

## Tips for Tobi — read occasionally

- Batch related questions into ONE message instead of drip-feeding follow-ups.
- Paste error output verbatim — keep doing this.
- Scope audit requests ("check the settlement logic") instead of "what else is wrong" — same
  value, far fewer tokens.
- One feature per session for big builds; paste the architecture rules plus only the relevant
  spec section.
- Reread the previous answer before asking a follow-up — several past follow-ups were already
  answered.
- Don't move project folders mid-work; if it has to happen, tell the AI first.
- Use plain Sonnet for well-specced execution work; save extended thinking for refactors and
  cross-file logic.
- Requests don't need to be phrased as hard requirements — loose ideas are welcome and expected
  to be evaluated, not blindly implemented (see `ENGINEERING_STANDARDS.md`). Marking something as
  a genuine hard requirement, when it matters, helps the AI calibrate how much latitude it has.
