# Phase 1 Prompt-Centered Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the first production-shaped vertical slice of the AI Image Command Center: a responsive prompt-centered Studio with four named size presets, accessible transient settings layers, exact-prompt transparency, local versioned persistence, and real hosted Hugging Face provider boundaries.

**Architecture:** Build a greenfield Next.js 16 App Router application with framework-independent domain modules, application ports, local Dexie/OPFS infrastructure, and server-only hosted-provider adapters. The default screen is the prompt-first Studio; the optional workflow editor remains Phase 2. Provider credentials stay in encrypted HttpOnly cookies or server-only environment variables, and the production UI has no mock-generation path.

**Tech Stack:** Next.js 16, React 19, strict TypeScript, Tailwind CSS 4, Radix/shadcn primitives, Lucide icons, TanStack Query, Zustand, Zod, Dexie, OPFS, `@huggingface/inference`, `@gradio/client`, Vitest, Testing Library, MSW, Playwright, and axe-core.

## Global Constraints

- Build application code and assets from scratch in this repository. Do not copy from `ai-image-command-center-grok-build` or any earlier application; SkillOpt is the sole approved reuse.
- The Studio must expose only Square (1:1), Portrait (4:5), Story (9:16), and Landscape (16:9). Landscape is the default.
- Do not expose sampler, scheduler, execution schedule, seed, raw model parameters, pixel dimensions, quality controls, automatic best-image selection, self-hosted models, dedicated endpoints, or local model downloads.
- The prompt dock visibly contains Model, Add images, preset size, Context, Elements, and Generate.
- Model and size use anchored popovers; references and elements use modal dialogs; context uses a right-side sheet. Only one layer is open at once, Escape closes it, and focus returns to its trigger.
- Always show and hash the exact provider-bound final prompt before generation. A hash mismatch blocks submission.
- Production generation calls runtime-verified hosted Hugging Face routes or a curated public Gradio Space. Test mocks stay inside tests.
- Quota-consuming or remotely persistent actions require explicit user confirmation. A failed provider call preserves the prepared prompt, controls, and references.
- Persist prompt versions, generation runs, output assets, and provenance locally before reporting generation complete.
- Meet WCAG 2.2 AA behavior, reduced motion, 200% zoom, visible focus, live generation status, and usable 320 CSS-pixel reflow.
- Design target: `C:/Users/marko/OneDrive/Documents/SkillOpt + Random/design-prompt-overlay-1.png`, `design-prompt-overlay-2.png`, and `design-prompt-overlay-3.png`; keep graphite/charcoal surfaces, soft-white text, teal status, electric-blue focus/selection, and acid-lime only for the primary Generate action.

---

### Task 1: Application foundation and visual system

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `vitest.config.ts`, `vitest.setup.ts`, `playwright.config.ts`, `.env.example`, `.gitignore`
- Create: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/studio/page.tsx`, `src/app/globals.css`
- Create: `src/components/layout/app-shell.tsx`, `src/features/studio/studio-screen.tsx`
- Test: `src/features/studio/studio-screen.test.tsx`

**Interfaces:**
- Produces: a `/studio` route, semantic design tokens, app navigation, responsive canvas, empty generation stage, recent-history rail, and prompt-dock mounting region.

- [ ] Write `studio-screen.test.tsx` first to assert the Studio landmark, primary navigation, empty generation stage, prompt textarea, and Generate button are rendered; run `npm test -- studio-screen.test.tsx` and confirm it fails because modules do not exist.
- [ ] Create the strict Next.js/Tailwind/Vitest scaffold and install pinned compatible dependencies; run the same test until it passes.
- [ ] Implement the desktop shell at the reference viewport and the 320px reflow using tokens: `--canvas: #070a0d`, `--surface: #10161a`, `--surface-raised: #161d21`, `--border: #2a3439`, `--text: #f3f6f7`, `--muted: #98a3aa`, `--teal: #20d5cf`, `--blue: #2997ff`, `--lime: #c7ff00`.
- [ ] Add explicit focus-visible and reduced-motion rules. No fake history images or mock-provider labels may appear.
- [ ] Run `npm run typecheck`, `npm run lint`, and the focused test; commit as `feat: scaffold prompt-centered studio`.

### Task 2: Typed domain, exact-prompt invariant, and local persistence

**Files:**
- Create: `src/domain/assets/types.ts`, `src/domain/prompts/final-prompt.ts`, `src/domain/generations/types.ts`, `src/domain/generations/state-machine.ts`
- Create: `src/application/ports/asset-repository.ts`, `src/application/ports/object-store.ts`, `src/application/ports/hosted-generation-provider.ts`
- Create: `src/infrastructure/local/database.ts`, `src/infrastructure/local/dexie-asset-repository.ts`, `src/infrastructure/local/opfs-object-store.ts`
- Test: `src/domain/prompts/final-prompt.test.ts`, `src/domain/generations/state-machine.test.ts`, `src/infrastructure/local/dexie-asset-repository.test.ts`

**Interfaces:**
- Produces: `composeFinalPrompt(source: PromptSource): Promise<FinalPromptSnapshot>`, `assertPreparedPrompt(snapshot, submittedText): Promise<void>`, `AssetRepository`, `ObjectStore`, and valid generation transitions.
- `FinalPromptSnapshot` contains `sourceText`, `providerBoundText`, `sha256`, and `createdAt`.

- [ ] Write final-prompt tests first for stable SHA-256 output and mismatch rejection; verify RED.
- [ ] Implement browser/server-compatible Web Crypto hashing and the mismatch guard; verify GREEN.
- [ ] Write generation-state tests first for `draft -> prepared -> confirming -> submitting -> storing -> completed` plus distinct failure/cancel transitions; verify RED then implement and verify GREEN.
- [ ] Write persistence tests first with `fake-indexeddb` for immutable prompt versions, heads, events, edges, and transaction rollback; verify RED then implement Dexie schema version 1 and verify GREEN.
- [ ] Implement OPFS storage with content-hash paths and an explicit unsupported-browser error; never mark a run complete before `put()` succeeds.
- [ ] Run all Task 2 tests, typecheck, and lint; commit as `feat: add versioned local generation domain`.

### Task 3: Prompt dock and accessible transient layers

**Files:**
- Create: `src/features/studio/components/prompt-dock.tsx`, `model-popover.tsx`, `preset-size-popover.tsx`, `reference-picker-dialog.tsx`, `context-editor-sheet.tsx`, `element-collections-dialog.tsx`, `final-prompt-preview.tsx`, `quota-privacy-notice.tsx`
- Create: `src/features/studio/studio-store.ts`, `src/components/ui/*` only for the Radix/shadcn primitives actually used
- Modify: `src/features/studio/studio-screen.tsx`, `src/app/globals.css`
- Test: `src/features/studio/prompt-dock.test.tsx`, `src/features/studio/prompt-layers.test.tsx`

**Interfaces:**
- Produces: `PresetSize = "square" | "portrait" | "story" | "landscape"`, `PROMPT_PRESETS`, and a controlled `PromptDock` that emits prepared generation intent.

- [ ] Write tests first asserting only the four named presets exist, Landscape is default, and forbidden labels/inputs (`quality`, `sampler`, `scheduler`, pixel width/height) are absent; verify RED.
- [ ] Implement prompt auto-grow/manual resize, control orbit, final-prompt preview, copy action, and explicit Clear action; verify GREEN.
- [ ] Write interaction tests first for each layer, only-one-open behavior, Escape dismissal, outside-click popover dismissal, modal focus trap, and trigger focus restoration; verify RED.
- [ ] Add the accessible Radix popover/dialog/sheet primitives and implement the reference upload/selection empty state, context form, and element-collection empty/create state; verify GREEN.
- [ ] Match the three accepted visual states at 1490x1058 without introducing raster mock results. Run focused tests, typecheck, lint, and commit as `feat: add accessible prompt dock layers`.

### Task 4: Hosted-provider authentication, catalog, and adapters

**Files:**
- Create: `src/infrastructure/auth/huggingface-oauth.ts`, `src/infrastructure/auth/encrypted-session.ts`
- Create: `src/infrastructure/providers/catalog/provider-catalog.ts`, `src/infrastructure/providers/huggingface-inference/adapter.ts`, `src/infrastructure/providers/huggingface-spaces/adapter.ts`, `src/infrastructure/providers/errors.ts`
- Create: `src/app/api/auth/huggingface/start/route.ts`, `src/app/api/auth/huggingface/callback/route.ts`, `src/app/api/auth/huggingface/disconnect/route.ts`, `src/app/api/providers/catalog/route.ts`, `src/app/api/providers/refresh/route.ts`
- Test: `src/infrastructure/auth/huggingface-oauth.test.ts`, `src/infrastructure/providers/provider-contract.test.ts`, `src/app/api/providers/catalog/route.test.ts`

**Interfaces:**
- Consumes: `HostedGenerationProvider` and normalized controls from Task 2.
- Produces: PKCE helpers, encrypted HttpOnly provider session, `ProviderCatalogSnapshot`, `HuggingFaceInferenceAdapter`, `HuggingFaceSpaceAdapter`, and normalized provider errors.

- [ ] Write OAuth tests first for a 43–128 character verifier, S256 challenge, cryptographic state validation, exact scopes `openid profile inference-api`, secure/SameSite/HttpOnly cookies, and callback rejection on mismatch; verify RED then implement and verify GREEN.
- [ ] Write the shared provider contract first for discovery, inspection, preset mapping, preparation, submit, abort, and normalized 401/402/429/5xx/schema/unsafe-response errors; verify RED.
- [ ] Implement the Inference adapter using a server-only OAuth token or local-development `HF_TOKEN`; map named presets privately and return validated image bytes plus actual dimensions.
- [ ] Implement the Gradio adapter around `@gradio/client`, configured by an allowlisted `HF_PUBLIC_SPACE_ID` and `HF_PUBLIC_SPACE_API_NAME`; validate its live OpenAPI contract and show a disabled reason when absent or incompatible.
- [ ] Implement a six-hour timestamped catalog cache that validates Hub model metadata at runtime and labels access class, health, capability, source, and last check. Unknown/promotional/paid endpoints are disabled by default.
- [ ] Run provider/auth tests, typecheck, lint, and commit as `feat: add hosted hugging face providers`.

### Task 5: Real generation path, persistence, and recovery UI

**Files:**
- Create: `src/application/commands/prepare-generation.ts`, `src/application/commands/submit-generation.ts`
- Create: `src/app/api/generations/route.ts`, `src/app/api/generations/[runId]/route.ts`
- Create: `src/features/studio/components/generation-stage.tsx`, `provider-picker.tsx`, `history-filmstrip.tsx`, `generation-confirmation-dialog.tsx`
- Create: `src/features/studio/use-generation.ts`
- Modify: `src/features/studio/studio-screen.tsx`, `src/features/studio/components/prompt-dock.tsx`
- Test: `src/application/commands/submit-generation.test.ts`, `src/features/studio/generation-flow.test.tsx`

**Interfaces:**
- Consumes: exact-prompt guard, provider catalog/adapters, `AssetRepository`, and `ObjectStore`.
- Produces: prepare -> confirm -> submit -> validate -> hash -> store -> provenance -> result flow with retryable prepared intent.

- [ ] Write command tests first proving hash mismatch blocks before provider submission, confirmation is required, unsafe MIME/oversized output fails, and persistence completes before success; verify RED.
- [ ] Implement server generation routes and command orchestration with abort signals, 60-second request timeout, server-only tokens, and redacted logs; verify GREEN.
- [ ] Write UI tests first for disconnected, ready, confirming, submitting, storing, completed, authentication, insufficient-credit, rate-limit, schema-change, timeout, unsafe-response, offline, and retry states; verify RED.
- [ ] Implement provider picker, quota/privacy disclosure, confirmation dialog, restrained live-region status, result viewer, and persisted recent history. Generate never changes or clears the authored prompt.
- [ ] Add `test:live:huggingface` as an opt-in server-side smoke script that skips with a clear reason when no credential is configured and writes no secrets/private prompts.
- [ ] Run Task 5 tests, typecheck, lint, and commit as `feat: connect real hosted generation flow`.

### Task 6: Browser, accessibility, fidelity, and completion gates

**Files:**
- Create: `tests/e2e/studio.spec.ts`, `tests/e2e/accessibility.spec.ts`
- Create: `design-qa.md`
- Modify: `PLANS.md`, `README.md`, and implementation files needed to fix QA findings

**Interfaces:**
- Produces: verified desktop/mobile Studio, documented setup/provider limitations, Phase 1 progress record, and no actionable P0/P1/P2 design mismatches.

- [ ] Write Playwright tests for `/ -> /studio`, prompt editing, each of the four presets, all settings layers, Escape/focus restoration, final-prompt visibility, disconnected recovery, and 320px reflow; run and verify failures before fixes.
- [ ] Add axe checks and keyboard-only interaction coverage; fix violations and rerun.
- [ ] Run `npm run typecheck`, `npm run lint`, `npm run test`, `npm run test:e2e`, and `npm run build` with zero failures.
- [ ] Use the configured in-app Browser first for desktop and mobile interaction QA. Capture the implementation at the reference viewport and compare it with the accepted concepts in a combined visual input.
- [ ] Write `design-qa.md` with source/implementation dimensions, interaction state, at least five fidelity surfaces, iteration history, remaining P3 notes, and exactly `final result: passed` only when all P0/P1/P2 issues are fixed.
- [ ] Update `PLANS.md` checkboxes and `README.md` with honest setup, OAuth/Space configuration, free-quota limits, and the live-smoke status. Review `git diff --check` and dependency/source provenance.
- [ ] Commit as `test: verify phase 1 studio` and run a final whole-branch review before branch handoff.

## Self-review result

- Spec coverage: Tasks 1–6 cover the Phase 1 Studio shell, exact-prompt invariant, local versioning, hosted adapters, recovery, responsive accessibility, and visual QA. The optional semantic workflow editor remains Phase 2 as required.
- Explicit limitation: a successful live hosted image cannot be claimed without a configured user OAuth app or local `HF_TOKEN` and available free quota. The app and smoke command must report that as a credential/quota limitation, never substitute a fake result.
- Placeholder scan: no implementation step defers required behavior or permits production mocks.
- Type consistency: tasks share the exact `FinalPromptSnapshot`, `PresetSize`, `HostedGenerationProvider`, `AssetRepository`, and `ObjectStore` boundaries defined above.
