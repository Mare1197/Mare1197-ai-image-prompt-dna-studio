# Current State

Last updated: 2026-07-31  
Completed phase: 20 — acceptance hardening and handoff  
Next recommended work: credentialed provider smoke testing

## Repository baseline

- Worktree: `C:\tmp\ai-image-command-center-phase1`
- Branch: `MiniPCCodex/local-first-studio-complete`
- Remote specification documentation was integrated without resetting local
  history; merge commit: `5da5241`
- The Phase 0–20 implementation is currently uncommitted
- No deployment or remote push has been performed

## Implemented system

The Studio now keeps its major responsibilities in independently testable
modules:

- framework-independent Prompt DNA, validation, mutation, inheritance, diff,
  serialization, migration, summaries, and field-state controls
- separate persistence contracts and in-memory, browser-storage, and
  IndexedDB adapters with migrations, seeds, audit records, and verified
  backup/restore
- separately loaded, validated, indexed built-in and user bank content
- visual-direction, adult-editorial character/wardrobe, creature, footwear,
  vehicle, wrap, livery, decal, and preset data
- lock-aware compatibility, positive reframing, deterministic prompt
  composition, immutable history, branching, and variations
- multi-reference records with roles, priority, weighting, crop/focus,
  include/ignore/lock state, notes, version linkage, and conflict reporting
- structured presets and recipes, workflows with explicit approvals and audit
  history, result comparison, feedback, correction branches, and reusable
  learning records
- a responsive Studio shell, Prompt Architect, Prompt DNA matrix, references,
  bank browsers/editors, subject profiles, history, results, feedback,
  presets, workflows, and an in-project Design Lab

The internal `/design-lab` route is the separate in-project UI design thread.
Its reviewed captures are:

- `design-lab-desktop.png`
- `design-lab-narrow.png`
- `studio-phase12-desktop.png`
- `banks-phase14-desktop.png`

Workspace layout, filters, active work, and per-route scroll positions are
persisted. The Prompt DNA matrix exposes lock, change, randomization, and
exclusion state for populated document, human, creature, and vehicle fields.
Character and creature profiles save through their dedicated repositories and
can be reloaded and applied without bypassing exact locks or adult-editorial
validation.

## Generation boundary

Production generation is restricted to the two approved adapter families:
ChatGPT Images and Nano Banana Pro. The exact active
`CLEAN_RENDER_PROMPT` is displayed, checksummed, and is the only prompt
submitted. Generation remains an explicit user action; there is no automatic
winner selection and no production mock provider.

Without server-side user credentials, the application remains fully usable in
prompt-only mode and returns an honest unavailable response for generation.
No live quota-consuming provider smoke test was run during Phase 20.

Legacy Hugging Face routes and dependencies remain physically present but are
disconnected from the production catalog and generation path. They are
technical debt, not an approved provider surface.

## Final verification

| Gate | Result |
|---|---|
| Full Vitest suite | 60 files, 314 tests passed |
| Type checking | Passed |
| ESLint | Passed |
| Next.js production build | Passed with isolated output |
| Playwright | 40/40 passed |
| Browser coverage | 10 critical routes at desktop and mobile widths |
| Browser assertions | No horizontal overflow, focus visibility, reduced motion |
| Live provider smoke | Not run; user credentials were not available |

## Handoff

No ordinary implementation phase remains open. The next safe task is one
credentialed smoke generation for each approved provider, recording non-secret
provenance and payload checks. After that, disconnected legacy provider code
may be removed and a release may be committed, pushed, or deployed only with
explicit user authorization.
