# Testing

Last updated: 2026-07-31  
Baseline: completed Phase 20

## Final gates

| Gate | Result |
|---|---|
| Vitest | 60 files, 314 tests passed |
| TypeScript | Passed |
| ESLint | Passed |
| Production build | Passed with isolated Next.js output |
| Playwright | 40/40 passed |
| Live provider smoke | Not run; credentials unavailable |

Playwright covers 10 critical routes at both desktop and mobile widths. Each
route is checked for horizontal overflow, visible keyboard focus, and
reduced-motion behavior.

## Coverage summary

The automated suite covers:

- Prompt DNA creation, validation, stable addressing, immutable mutation,
  inheritance, locks, change/randomization/exclusion state, diffs,
  serialization, migration, and summaries
- storage repositories, reload behavior, transactions, stale writers,
  migrations, seeds, audits, hashed export/restore, and corrupt-input rejection
- lazy bank loading, schema validation, search, aliases, favorites, user
  entries, adult-editorial rules, prohibited footwear, vehicles, and
  independent customization layers
- compatibility priority, lock-aware repair, positive reframing, deterministic
  prompt composition, exact clean-prompt submission guards, history,
  branching, and variation scopes
- reference roles and conflict handling, structured presets and recipes,
  workflow approvals/audit/undo, result comparison, feedback, corrective
  branches, and reusable lessons
- responsive shell state, persisted filters and scroll positions, Prompt DNA
  state controls, character/creature lifecycle, and provider route boundaries

## Required regression gates

For any further change, run:

1. Focused tests for the changed package or feature
2. Full Vitest suite
3. Type checking
4. ESLint
5. Production build
6. Relevant Playwright coverage
7. Diff review and handoff-document updates

Live generation acceptance additionally requires user-supplied server
credentials. Record only non-secret provider/model, timing, output, and
checksum evidence; never store credentials or private prompt text.
