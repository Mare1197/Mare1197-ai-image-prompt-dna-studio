# AI Image Command Center Implementation Plan

## Prompt DNA Studio phased expansion — 2026-07-31

The Prompt DNA Studio expansion is governed by the compact handoff set in
`docs/current-state.md`, `docs/architecture.md`, `docs/data-model.md`, and
`docs/next-phase.md`. Those documents supersede stale sequencing details in
this older plan where the two conflict; the product rules and source-priority
chain below remain binding.

> **Supersession notice:** The fetched repository authority permits only
> ChatGPT Images and Nano Banana Pro. All Hugging Face/Gradio architecture,
> tasks, checkmarks, pricing notes, and acceptance items later in this legacy
> document are historical baseline evidence, not the active provider plan.
> Phase 19 replaced that production surface while preserving prompt-only
> operation and the exact active `CLEAN_RENDER_PROMPT` submission rule.

| Phase | Status | Deliverable |
|---|---|---|
| 0 | Complete | Repository audit, architecture, database strategy, bank-loading strategy, risks, and acceptance checklist |
| 1 | Complete | Canonical shared types, framework-independent Prompt DNA v1, validation, immutable mutation, inheritance, diffing, serialization, migration, summaries, and unit tests |
| 2 | Complete | Repository contracts, in-memory storage, browser and IndexedDB adapters, migrations, backup/restore, seeds, and storage-boundary validation |
| 3 | Complete | Bank schemas, category manifests, lazy loader, search/alias indexes, user entries, favorites, import/export, and representative fixtures |
| 4 | Complete | Approved visual-direction bank data and compatibility combinations |
| 5 | Complete | Adult-safe character, wardrobe, footwear, creature, pose, and reframing data |
| 6 | Complete | Approved vehicle, modification, wrap, livery, decal, alias, preset, and reframing data |
| 7 | Complete | Lock-aware compatibility and positive-reframing engines |
| 8 | Complete | Stable universal prompt composition |
| 9 | Complete | Immutable prompt history and branching |
| 10 | Complete | Lock- and scope-aware variation engine |
| 11 | Complete | Multi-reference engine, selective extraction proposals, roles, locks, and conflicts |
| 12 | Complete | Persistent responsive application shell and layout |
| 13 | Complete | Prompt Architect and exact clean-prompt workflow |
| 14 | Complete | Modular bank browsers, editors, profiles, and Prompt DNA controls |
| 15 | Complete | Prompt history, branching, result viewing, comparison, and metadata |
| 16 | Complete | Structured presets, recipes, result feedback, and learning records |
| 17 | Complete | Accessible semantic workflows with approvals, audit, undo, and restore |
| 18 | Complete | Persistence integration, backup evolution, and workspace restoration |
| 19 | Complete | Approved provider catalog and guarded generation boundary |
| 20 | Complete | Acceptance hardening, responsive browser verification, Design Lab, and handoff |

Phases 0–20 are complete in the local worktree. Final gates passed: 60 Vitest
files and 314 tests, type checking, ESLint, an isolated production build, and
40/40 Playwright checks across 10 critical desktop/mobile routes. Live provider
smokes remain external acceptance work because user credentials were not
available.

**Goal:** Build a local-first command center for composing, generating, comparing, organizing, and tracing AI-image work while preserving the exact prompt, inputs, lineage, and user context behind every result.

**Architecture:** Use a Next.js application organized as vertical product slices around a framework-independent typed domain. IndexedDB is the canonical metadata store; OPFS is the primary content-addressed binary store with an IndexedDB fallback for browsers where OPFS is unavailable. Portable versioned backups—not background cloud sync—are the recovery and transfer boundary. Image generation uses only the approved ChatGPT Images and Nano Banana Pro adapters; without credentials the application remains honestly prompt-only.

**Tech Stack:** Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS 4, Radix primitives, Lucide icons, Zustand for ephemeral UI state, Zod, Dexie/IndexedDB, OPFS with IndexedDB object fallback, server-only approved-provider adapters, Vitest, Testing Library, `fake-indexeddb`, Playwright, and stateless-host-compatible application boundaries.

## Global constraints

- Source priority is: user instructions, `AGENTS.md`, `docs/PRODUCT_SPEC.md`, `docs/DIAGRAMS.md`, `docs/DESIGN_DIRECTION.md`, then `prompts/INITIAL_BUILD_PROMPT.txt`.
- The repository is a greenfield implementation. The existing documents are requirements and references, not reusable application code.
- Do not copy or adapt existing components, layouts, styles, assets, schemas, application scaffolding, or implementation files from any prior project.
- SkillOpt is the only approved reuse. Integrate it through a narrow project-local tooling adapter; do not copy unrelated code from the SkillOpt source project or make the shipped application depend on its internal implementation.
- Node-based workflows are allowed as a simple optional composition surface, but they must use a small fixed vocabulary of product-level nodes. Do not expose samplers, schedulers, raw model parameters, pixel dimensions, quality tiers, or an automatic “best image” decision.
- Do not run an agent on every keystroke. Agent work must be manually invoked or clearly debounced, cached, reversible, and attributable.
- Never silently overwrite an asset, prompt, provider request, or user-authored value. Create an immutable version or a reversible proposal.
- Show the exact final prompt before generation and persist the exact submitted prompt with the result.
- Require explicit confirmation before paid, quota-consuming bulk, destructive, or remotely persistent operations.
- Preserve work-session context and treat every documented asset kind as a first-class typed record.
- Production image generation must call a hosted provider. Network stubs are allowed only inside automated tests.
- Self-hosted models, local model weights, user-managed GPU servers, Hugging Face Inference Endpoints, and self-hosted Spaces are out of scope.
- “Simple node workflows” means prompt, reference/collection, style/context, generate, and results nodes connected in a readable flow. No execution schedules, sampler graphs, low-level inference plumbing, or arbitrary plugin-node ecosystem is in scope. Node.js remains only the Next.js build/runtime toolchain.

---

## 1. Recommended stack

| Concern | Choice | Reason |
|---|---|---|
| Web application | Next.js 16 App Router + React 19 + strict TypeScript | Supports server-only OAuth/token handling, route handlers, and route-based product slices without a separate API service. |
| Styling and primitives | Tailwind CSS 4, shadcn/ui, Radix UI, Lucide icons | Accessible primitives remain customizable enough to match the supplied product design. Do not invent a new design language during implementation. |
| Ephemeral UI state | Zustand | Limited to panel sizes, selections, open overlays, comparison mode, and unsaved interaction state. Domain records stay in repositories. |
| Runtime validation | Zod | Validates provider responses, persisted records, migrations, and route inputs at trust boundaries. |
| Local metadata | Dexie over IndexedDB | Mature transactions, indexes, migrations, and testability for a local-first asset graph. |
| Local binary content | Content-addressed OPFS with an IndexedDB fallback | Keeps originals out of large metadata rows where supported while remaining functional in browsers without OPFS. Corruption never silently triggers fallback. |
| Recovery and transfer | Versioned full-workspace backup/export with merge or replace restore | Preserves metadata, lineage, runs, drafts, and referenced bytes without requiring an account or cloud database. Merge refuses history collisions. |
| Hosted image generation | `@huggingface/inference` and `@gradio/client` behind adapters | Covers Hugging Face-routed providers plus public hosted Gradio/ZeroGPU Spaces without operating model infrastructure. |
| Hugging Face connection | Custom Hugging Face OAuth/OIDC route flow with PKCE | Requests the narrow `openid profile inference-api` scopes and keeps access tokens in server-only sessions; environment tokens remain a development fallback. |
| Hosting | Netlify-compatible Next.js deployment | Keeps hosting stateless because browser storage remains canonical. Provider jobs must not assume an indefinitely running request. |
| Unit/integration tests | Vitest, Testing Library, `fake-indexeddb` | Deterministic tests for domain behavior, UI, persistence, recovery, and provider contracts. |
| Browser verification | In-app Browser backed by Playwright | Verifies the real responsive flow, interactions, browser storage, and console health. |
| Approved reusable tooling | SkillOpt behind `tools/skillopt/` scripts/configuration | The only permitted reuse from a prior project. Treat it as development/agent optimization tooling, not a browser runtime dependency or product feature. |

### Persistence and hosting decision

Neon, Supabase, and automatic cross-device sync are removed from the recommended product path. They add identity, conflict resolution, privacy, cost, and remote-deletion semantics that fight the user's local-storage priority. IndexedDB plus resilient content-addressed object storage is canonical; versioned backups are the explicit portability mechanism. Netlify hosts only the stateless Next.js application and same-origin provider routes.

Phase 1 requires no remote database or hosting account. It requires network access to at least one live hosted generation route; the preferred path is the user's Hugging Face account and quota.

---

## 2. Repository architecture

```text
src/
  app/
    (workspace)/                 # page composition and route-level loading
    api/                         # thin same-origin provider/auth endpoints
  domain/
    assets/                      # asset union, versions, edges, events
    prompts/                     # prompt blocks, snapshots, composition
    generations/                 # requests, runs, results, status transitions
    projects/                    # projects, work sessions, collections
  application/
    commands/                    # state-changing use cases
    queries/                     # read models for screens
    ports/                       # provider, repository, object-store interfaces
    policies/                    # confirmation, quota, lineage, retention rules
  infrastructure/
    local/                       # Dexie, OPFS, migrations, outbox
    auth/                        # Hugging Face OAuth session integration
    providers/
      huggingface-inference/     # routed hosted providers
      huggingface-spaces/        # public Gradio/ZeroGPU Spaces
      catalog/                   # discovery, validation, health cache
  features/
    studio/
    workflows/                   # simple product-level node flows only
    provider-catalog/
    history/
    assets/
    projects/
    batches/
    chat/
    radial-actions/
    agents/
    settings/
  components/
    ui/                          # approved shared primitives only
    layout/                      # app shell and workspace chrome
  workers/                       # hashing, thumbnails, import/export
  test/                          # shared factories and provider fixtures
```

Rules:

- Create every application directory and file from scratch. Do not import a prior application's source tree or generated UI.
- Route files compose features; they do not contain domain logic or provider payload construction.
- Each feature owns its components, hooks, query keys, and feature tests.
- Domain modules are framework-independent and must not import React, Dexie, or provider SDKs.
- Infrastructure implements application ports. Provider-specific fields never escape an adapter except as namespaced diagnostic metadata.
- Commands are the only path for persistent changes. Queries return immutable read models.
- Cross-feature communication uses typed commands/events, not imports into another feature's internal files.

```mermaid
flowchart LR
    UI[Routes and feature components] --> APP[Commands and queries]
    APP --> DOMAIN[Typed domain]
    APP --> PORTS[Application ports]
    PORTS --> LOCAL[Dexie and OPFS]
    PORTS --> HF[Hosted Hugging Face adapters]
    HF --> ROUTER[HF Inference Providers]
    HF --> SPACES[Public Gradio and ZeroGPU Spaces]
```

---

## 3. Typed first-class asset data model

Use branded string IDs and discriminated unions. Store immutable versions separately from the current asset head so edits never erase history.

```ts
type AssetKind =
  | "prompt"
  | "promptBlock"
  | "image"
  | "batch"
  | "reference"
  | "preset"
  | "style"
  | "template"
  | "character"
  | "product"
  | "chat"
  | "recipe"
  | "project"
  | "workSession"
  | "variationProfile"
  | "workspaceSnapshot"
  | "collection"
  | "note";

interface AssetHead<K extends AssetKind = AssetKind> {
  id: AssetId;
  kind: K;
  currentVersionId: AssetVersionId;
  projectIds: ProjectId[];
  title: string;
  tags: string[];
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  archivedAt: IsoDateTime | null;
}

interface AssetVersion<K extends AssetKind = AssetKind> {
  id: AssetVersionId;
  assetId: AssetId;
  kind: K;
  revision: number;
  payload: AssetPayloadByKind[K];
  contentRefs: ContentRef[];
  parentVersionIds: AssetVersionId[];
  changeReason: string;
  actor: ActorRef;
  createdAt: IsoDateTime;
}
```

`AssetPayloadByKind` is an exhaustive TypeScript map. Important payload requirements:

- `prompt`: ordered prompt-block references, exact composed text, negative text when supported, language, and composition metadata.
- `image`: dimensions, MIME type, content hash, thumbnail reference, generation run ID, source/license metadata, and visual-analysis status.
- `batch`: ordered generation run IDs, comparison state, selected items without a machine-chosen winner, and batch intent.
- `reference`, `style`, `character`, `product`: source content, crop/focus metadata, strength or role constraints, rights/source notes, and reusable labels.
- `preset`, `template`, `recipe`, `variationProfile`: normalized product controls and references to reusable prompt/style/reference assets; never raw sampler/scheduler, pixel-dimension, or quality-tier UI fields.
- `recipe` may store a small directed workflow of approved node kinds (`prompt`, `references`, `contextStyle`, `generate`, `results`). The `contextStyle` node represents the single Context/Style product node. It must remain serializable, versioned, acyclic in Phase 1, and executable without exposing provider internals.
- `chat`: messages, cited asset/version IDs, tool proposals, approvals, and applied/reverted command IDs.
- `project`, `workSession`, `workspaceSnapshot`, `collection`: membership and workspace state by stable IDs, not duplicated embedded assets.

Relationships are also first-class and version-aware:

```ts
type AssetRelation =
  | "derivedFrom"
  | "generatedFrom"
  | "usesReference"
  | "usesStyle"
  | "variantOf"
  | "belongsToBatch"
  | "belongsToProject"
  | "attachedToChat"
  | "savedAsPreset"
  | "supersedes";

interface AssetEdge {
  id: AssetEdgeId;
  relation: AssetRelation;
  fromAssetId: AssetId;
  fromVersionId: AssetVersionId | null;
  toAssetId: AssetId;
  toVersionId: AssetVersionId | null;
  metadata: Record<string, JsonValue>;
  createdAt: IsoDateTime;
}
```

Every durable mutation appends an `AssetEvent` with `commandId`, actor, timestamp, affected versions, confirmation evidence when required, and an optional inverse command. Agent outputs are proposals until the user applies them.

### Generation records and exact-prompt invariant

```ts
interface GenerationRun {
  id: GenerationRunId;
  providerEndpointId: ProviderEndpointId;
  modelId: string;
  promptAssetVersionId: AssetVersionId;
  exactFinalPrompt: string;
  exactFinalPromptSha256: string;
  normalizedControls: GenerationControls;
  providerRequestSha256: string;
  referenceVersionIds: AssetVersionId[];
  status: GenerationStatus;
  quotaClass: FreeAccessKind;
  remoteJobId: string | null;
  outputAssetIds: AssetId[];
  error: GenerationError | null;
  startedAt: IsoDateTime;
  completedAt: IsoDateTime | null;
}
```

`prepare()` must fail if the hash of the prompt shown in the final-prompt preview differs from the hash about to be submitted. Provider-required wrappers or transformations must be displayed before confirmation and persisted separately from the user-authored source.

---

## 4. Provider adapter interfaces and hosted-free discovery

### Access policy

- Default: connect each user to Hugging Face with OAuth scope `inference-api`; usage is charged against that user's included credit or balance.
- Fallback: call curated public Gradio Spaces anonymously when their API is live and permits it.
- Never ship one owner token to browsers or share one owner token across a public deployment.
- A developer-only `HF_TOKEN` may be used for local smoke tests, stays server-side, and must never be the production default.
- No self-hosting fallback. If free quota is exhausted or all endpoints are down, show a precise unavailable/quota error and keep the prepared work intact.

### Free-access classification

```ts
type FreeAccessKind =
  | "monthly-credit"
  | "anonymous-daily-quota"
  | "account-daily-quota"
  | "limited-free-without-billing"
  | "promotional-credit"
  | "paid"
  | "unknown";
```

Only the first three classes are enabled by default in the Phase 1 picker. Promotional or ambiguous endpoints require an “Experimental providers” setting and a fresh health/terms check. Paid routes require a separate future confirmation flow and are out of Phase 1.

### Ports

```ts
interface HostedGenerationProvider {
  readonly providerId: ProviderId;
  discover(signal: AbortSignal): Promise<ProviderEndpoint[]>;
  inspect(endpoint: ProviderEndpoint, signal: AbortSignal): Promise<EndpointInspection>;
  prepare(input: GenerationIntent): Promise<PreparedGeneration>;
  submit(prepared: PreparedGeneration, signal: AbortSignal): Promise<SubmittedGeneration>;
  poll?(job: SubmittedGeneration, signal: AbortSignal): Promise<GenerationProgress>;
  cancel?(job: SubmittedGeneration, signal: AbortSignal): Promise<void>;
  normalizeError(error: unknown): GenerationError;
}

interface ProviderCatalog {
  refresh(signal: AbortSignal): Promise<ProviderCatalogSnapshot>;
  list(filter: ProviderFilter): Promise<ProviderEndpoint[]>;
  get(endpointId: ProviderEndpointId): Promise<ProviderEndpoint | null>;
}

interface PreparedGeneration {
  id: PreparedGenerationId;
  endpoint: ProviderEndpoint;
  exactDisplayedPrompt: string;
  exactDisplayedPromptSha256: string;
  normalizedControls: GenerationControls;
  providerPayloadSha256: string;
  confirmation: ConfirmationRequirement;
  expiresAt: IsoDateTime;
}
```

`GenerationControls` contains only product-approved capabilities such as a named preset size (`square`, `portrait`, `story`, or `landscape`), output count where quota policy permits it, reference roles, variation strength, and safety acknowledgement. The UI never exposes pixel dimensions, quality tiers, sampler, scheduler, or raw provider controls, even when an underlying API accepts them. Each adapter privately maps the selected preset to a supported provider request and records the resolved output dimensions in provenance after generation.

### Phase 1 adapters

1. `HuggingFaceInferenceAdapter`
   - Uses `@huggingface/inference` with the user's server-side OAuth token.
   - Discovers currently hosted text-to-image models/providers instead of hard-coding a permanent list.
   - Supports explicit provider selection and records the actual provider chosen by `auto` routing.
   - Categorizes usage as `monthly-credit`; handles insufficient-credit, rate-limit, gated-model, safety, timeout, and provider-unavailable errors distinctly.

2. `HuggingFaceSpaceAdapter`
   - Uses `@gradio/client` against public, hosted Gradio Spaces only.
   - Discovers candidate Spaces through the Hub, then validates each Space's `/gradio_api/openapi.json` contract before showing it.
   - Phase 1 uses a curated allowlist of verified repository IDs plus runtime health checks. Arbitrary user-entered Space URLs are deferred.
   - Treats all output as untrusted: HTTPS only, allowlisted MIME types, bounded response/file sizes, no HTML execution, no remote URL persistence without copying and hashing the image.
   - Records Space repo ID, commit/runtime metadata when available, endpoint name, schema hash, and access class.

### Catalog behavior

The catalog is a timestamped snapshot, not a claim that a static list is exhaustive. Each endpoint displays:

- live, degraded, sleeping, quota-exhausted, incompatible, or unknown status;
- text-to-image, image-to-image, edit, variation, inpaint, upscale, or other capability;
- anonymous/account requirement and free-access class;
- last verified time, source URL, provider/model/Space ID, license when declared, and known limits;
- a warning when terms, license, pricing, or API shape cannot be verified.

The app refreshes the catalog on explicit user request and at most once per six hours in the background. It retains the last known snapshot for browsing but never submits to a stale endpoint without revalidating it.

### Current hosted-free reality, researched 2026-07-16

- Hugging Face routed Inference Providers give free accounts a small monthly credit, currently documented as **$0.10 and subject to change**. This is free experimentation, not unlimited generation.
- Public ZeroGPU Spaces are hosted and callable, but daily GPU quotas are currently small: anonymous use is documented at 2 minutes/day and a free account at 5 minutes/day.
- Every public Gradio Space exposes an API contract, but owners can change, sleep, gate, rate-limit, or remove it. Availability is not an SLA.
- Replicate documents that select models can run free “for a bit” before billing is required; it is dynamic and is not a dependable unlimited tier.
- fal sandbox credits cannot be used through the API. Together currently documents no free trial. WaveSpeed is usage-based and does not document a guaranteed permanent free API tier. Nscale image generation is reachable through the Hugging Face router, where the Hugging Face credit policy applies.

Therefore Phase 1 must deliver real hosted generation and transparent quota failure, but it cannot truthfully promise unlimited or permanently free generations.

---

## 5. Route and component structure

### Pages

| Route | Responsibility |
|---|---|
| `/` | Redirect to `/studio` after local-storage readiness. |
| `/studio` | Main prompt-centered generation surface, transient settings layers, canvas/results, and recent history workflow. |
| `/workflows` | Saved simple node workflows using only approved product-level nodes; no sampler, scheduler, quality, or pixel controls. |
| `/workflows/[workflowId]` | Focused node canvas with prompt, references/context, generate, and results nodes plus an accessible ordered-list equivalent. |
| `/history` | Virtualized chronological runs/batches with filters and compare entry points. |
| `/assets` | Searchable first-class asset library across all asset kinds. |
| `/assets/[assetId]` | Asset details, immutable versions, relationships, provenance, and actions. |
| `/projects` | Project index and create/import flow. |
| `/projects/[projectId]` | Project-scoped studio, collections, sessions, and history. |
| `/batches/[batchId]` | Batch comparison without automatic ranking or winner selection. |

Settings and chat are route-aware overlays/drawers from the app shell. Prompt controls use anchored popovers for short choices and modal/side-sheet overlays for asset browsing or longer editing. Intercepting modal routes may be added after their full-page destination exists so deep links and browser navigation remain reliable.

### Route handlers

| Route | Responsibility |
|---|---|
| `/api/auth/huggingface/start` | Start OAuth authorization with PKCE and narrow scopes. |
| `/api/auth/huggingface/callback` | Validate state/code verifier, create encrypted session, and redirect. |
| `/api/auth/huggingface/disconnect` | Revoke/clear the local provider connection. |
| `/api/providers/catalog` | Return the filtered, cached, server-validated hosted provider catalog. |
| `/api/providers/refresh` | User-triggered refresh with abuse protection. |
| `/api/generations` | Validate a prepared request, submit it, and return result/job state. |
| `/api/generations/[runId]` | Poll or cancel providers that expose asynchronous jobs. |
| `/api/sync/*` | Deferred until the optional cloud-sync phase. |

### Primary components

- `AppShell`: navigation, connection status, offline status, settings, chat, and global command entry.
- `StudioLayout`: quiet full-canvas workspace with compact navigation, a centered prompt dock, results, and recent history; it must not default to a permanently open inspector.
- `PromptDock`: expandable prompt textarea with an integrated row of model, add images, preset size, context, elements, and Generate controls. These settings stay visually attached to the prompt box.
- `ModelPopover`: anchored single-choice model/provider menu with health and availability details; no raw inference parameters.
- `ReferencePickerOverlay`: add/upload choice followed by a large searchable asset-library modal with filters, favorites, and selected-state feedback.
- `PresetSizePopover`: anchored visual presets only—Square (1:1), Portrait (4:5), Story (9:16), and Landscape (16:9). Never display or accept pixel dimensions or a quality selector.
- `ContextEditorSheet`: right-side overlay for project intent, brand guidance, and reference images; never a permanently visible form.
- `ElementCollectionsOverlay`: large modal for reusable reference collections, including empty, create, select, and edit states.
- `PromptComposer`: structured blocks plus direct text editing with an explicit composition boundary inside `PromptDock`.
- `ReferenceTray`: compact selected thumbnails around the prompt dock with accessible remove/reorder controls and drag/button/keyboard alternatives.
- `WorkflowCanvas`: optional simple node editor limited to prompt, references, context/style, generate, and results nodes; paired with an ordered-list representation for keyboard and screen-reader operation.
- `FinalPromptPreview`: exact immutable preview and prompt hash immediately before Generate.
- `ProviderPicker`: verified free-capable endpoints, health, quota class, capability, and last check.
- `QuotaAndPrivacyNotice`: states whose quota is used and that prompts/references leave the device.
- `GenerationStage`: progress, cancellation where supported, results, errors, and retry from the same prepared intent.
- `VariantGrid` and `CompareView`: manual side-by-side comparison, zoom, pin, and user selection only.
- `HistoryFilmstrip`: recent version/run navigation without loading full-resolution originals.
- `AssetRelationPanel`: typed provenance graph rendered as an accessible list first; visualization is secondary.
- `ConfirmationDialog`: explicit summary of persistent, destructive, bulk, quota, or paid action.
- `ChatDrawer` and `AgentProposalCard`: later-phase, cited, reversible suggestions.
- `RadialActionMenu`: later-phase pointer accelerator with a complete linear keyboard/menu equivalent.

### Design and interaction instructions

- Use the supplied Krea screenshots for information architecture and interaction behavior, not for color. Retain the previous Command Center palette: near-black graphite canvas, charcoal elevated surfaces, soft white text, teal connection/status accents, electric blue for selection/focus where needed, and acid-lime only for the primary Generate action and active highlights.
- The prompt dock is the visual and interaction anchor. Model, references, preset size, context, and element collections sit in or immediately around its control row; do not distribute these controls across permanent inspector panels.
- Use progressive disclosure. Short, single-purpose choices open as anchored popovers aligned to their trigger. Asset browsing and element collections open as centered modal overlays. Context opens as a right-side sheet. Only one prompt setting layer may be open at a time.
- Dismiss non-destructive layers with Escape, outside click, or an explicit close control. Restore focus to the trigger on close. Trap focus only in modal dialogs/sheets, not in ordinary popovers.
- Popovers use the dark surface-elevation system and subtle borders; modal backdrops dim and lightly blur the underlying canvas without destroying orientation. Opening/closing motion is 150–250 ms and becomes opacity-only under reduced motion.
- The default studio must stay calm: prompt dock, one primary Generate action, recent or current imagery, and minimal navigation. Provider diagnostics, exact prompt/provenance, and advanced management remain one interaction away.
- The node workflow is optional and separate from the default prompt experience. Keep nodes large, few, and semantic; use smooth teal connectors, automatic layout, and no sampler/scheduler/schedule nodes or quality/pixel controls.

---

## 6. Persistence strategy

### Local canonical store, Phases 1–9

- Dexie tables: `assetHeads`, `assetVersions`, `assetEdges`, `assetEvents`, `generationRuns`, `providerCatalogSnapshots`, `workspaces`, `outbox`, and `settings`.
- OPFS paths: `/objects/{sha256-prefix}/{sha256}.{ext}`. Content hashes deduplicate imports and generated images.
- Store 256–512 px WebP thumbnails separately from originals; create them in a worker.
- A single transaction creates the output image asset/version, generation run update, provenance edges, and event record. If any part fails, no partial metadata commit is visible.
- Local schema migrations are versioned, forward-tested, and backed by an export-before-destructive-migration step.
- Exports use a versioned full-workspace backup containing metadata, lineage, generation runs, drafts, and referenced content bytes. Imports validate the format before committing and refuse merge collisions.
- Draft prompt text and panel state may autosave locally because that is reversible and device-local. Destructive cleanup, remote persistence, bulk generation, and paid use require confirmation.

### Storage pressure and retention

- Use `navigator.storage.estimate()` and request persistent browser storage after explaining why.
- Warn at 70% estimated quota and block new generation before a provider call if the output cannot be safely persisted.
- Never delete originals silently. Offer explicit cleanup by cache, thumbnail, orphan, or chosen asset with a preview of impact.
- Provider-cached remote URLs are not durable assets; copy, validate, hash, and store the returned image before marking a run complete.

### Portable recovery, Phase 10

- Add streamed archive output and import so very large libraries do not require one giant JSON allocation.
- Add signed integrity manifests and explicit previews for replace, partial restore, and orphan cleanup.
- Add scheduled local backup reminders and retention controls without uploading data automatically.
- Treat cross-device transfer as export/import unless the user later approves a separate sync product with its own privacy and conflict specification.

---

## 7. Accessibility and performance strategy

### Accessibility

- Target WCAG 2.2 AA.
- Every drag/reorder workflow has button and keyboard alternatives; dragging is never the only way to operate a feature.
- Every radial-menu action is available in a normal menu and command palette.
- Use semantic landmarks, headings, lists, buttons, dialogs, labels, and tables before ARIA customization.
- Preserve visible focus, restore focus after overlays, trap focus only in modal dialogs, and support full keyboard studio operation.
- Announce queued/running/completed/failed/cancelled generation states through a restrained `aria-live` region.
- Never use color alone for provider health, selection, quota, or errors.
- Respect reduced motion, high contrast, 200% zoom, text resizing, and 320 CSS-pixel reflow.
- Primary pointer targets should be at least 44×44 CSS pixels. Compact desktop controls must still meet WCAG minimum target spacing.
- Generated images require editable names/descriptions; automated alt-text proposals remain user-reviewed.

### Performance

- Server-render the shell and route metadata; lazy-load comparison, graph, chat, and agent features.
- Never load original images into list/grid views. Use bounded thumbnails and revoke object URLs when components unmount.
- Virtualize history and large asset grids.
- Perform hashing, thumbnailing, archive work, and large imports in Web Workers.
- Batch Dexie reads/writes and select indexed queries; do not scan all asset versions on studio load.
- Cache provider catalog data for six hours, but health-check the chosen endpoint immediately before submission.
- Use abort signals for discovery, generation, polling, and navigation; preserve the prepared intent after timeout.
- Initial targets: LCP under 2.5 s, INP under 200 ms, CLS under 0.1 on a representative mid-tier laptop; studio interaction must not wait for provider discovery.
- Add bundle-size reporting and fail CI on an unexplained route-level JavaScript increase above 10%.

---

## 8. Testing strategy

### Test layers

1. **Domain unit tests**
   - Exhaustive `AssetPayloadByKind` construction.
   - Immutable version creation and no-overwrite invariants.
   - Asset-edge validation and lineage traversal.
   - Exact-prompt hash equality and prepared-request expiry.
   - Generation state-machine transitions and inverse-command behavior.

2. **Persistence integration tests**
   - Dexie transactions, indexes, migrations, rollback, export/import, deduplication, and outbox idempotency using `fake-indexeddb`.
   - Real browser tests for OPFS because Node substitutes do not prove browser behavior.

3. **Provider contract tests**
   - Shared adapter suite for discovery, inspect, prepare, submit, polling, cancellation, and normalized errors.
   - Recorded schema fixtures for Hugging Face and Gradio live outside production code.
   - Malformed MIME, oversized file, changed Space schema, gated model, 401/402/429/5xx, timeout, and partial response cases.
   - Assert that sampler, scheduler, raw pixel dimensions, and quality-tier fields cannot enter normalized controls.
   - Assert deterministic adapter mapping from each named preset size to a provider-supported request and provenance capture of the resolved dimensions.

4. **Component tests**
   - Keyboard and screen-reader semantics for prompt-dock popovers, reference ordering, asset modal, context sheet, element collections, final prompt, simple workflow canvas/list, result grid, and comparison.
   - Confirmation boundaries and recovery after failure.

5. **End-to-end tests**
   - Compose → preview exact prompt → choose provider → confirm → generate → persist → revisit history → inspect lineage.
   - Offline local library behavior, refresh recovery, quota exhaustion, provider outage, and endpoint contract change.
   - Desktop and narrow responsive layouts plus automated axe checks.

6. **Live hosted smoke tests**
   - Kept out of ordinary PR CI because they consume scarce quota and depend on third parties.
   - Run manually before Phase 1 acceptance and on a scheduled low-frequency job with a dedicated test account/token.
   - Record endpoint/model, timestamp, schema hash, result MIME/dimensions, duration, and whether free credit/quota was used; never commit tokens or generated private inputs.

### Required commands after implementation begins

```text
npm run typecheck
npm run lint
npm run test
npm run test:e2e
npm run build
npm run test:live:huggingface   # explicit, quota-consuming smoke test
```

The application has no mock-generation mode. Recorded fixtures and contract doubles are test infrastructure only and cannot be selected from production UI or production environment configuration.

---

## 9. Phased vertical-slice implementation plan

Each phase must ship a usable path through UI, domain, persistence, adapters, and tests. Do not build all infrastructure first.

### 2026-07-30 — References + History vertical slice

- [x] Replaced session-only `File` references with content-addressed first-class reference assets. Imported PNG, JPEG, WebP, and GIF files are validated, hashed, stored in OPFS/IndexedDB fallback, listed in the saved-reference dialog, role-labeled, removable, and restored with the Studio draft.
- [x] Added an explicit hosted-capability boundary. Current verified text-to-image routes display why references cannot be submitted and disable generation until references are removed; the generation API independently rejects unsupported reference metadata and confirms that no reference bytes were uploaded.
- [x] Added real `/history`, `/library`, and `/projects` routes with local IndexedDB read models, active navigation, search/type filters, responsive asset cards, immutable favorite changes, prompt reuse, and local project creation.
- [x] Preserve non-empty Studio drafts as immutable prompt assets before New session clears the composer. Preservation failure keeps the current session intact.
- [x] Replaced automatic first-four comparison with deliberate two-to-four image selection. No winner or default candidate is chosen.
- [x] Added local result actions for download, exact-prompt copy, prompt cloning, favorite versioning, and creating a reusable reference from a generated image.
- [x] Added offline-specific generation recovery copy, reference size/type validation, accessible roles/removal controls, and focused capability/persistence tests.
- [x] Added native visible file controls plus a keyboard-first clipboard paste path. Both imports become the same validated, content-addressed local reference assets; clipboard import was verified end to end in the in-app browser and survives refresh.
- [x] Added focused asset details with overview metadata, immutable version/activity timelines, relationship links, archive confirmation, and reversible restore.
- [x] Added explicit project membership editing. Assignment and removal version both the member asset and project, retain historical relationship edges, and never silently assign new work.
- [x] Bounded History/Library/Projects reads to 48 assets per page, bulk-resolved current versions, added Load more, and applied `content-visibility` to long card grids.
- [x] Hardened encrypted session parsing by rejecting invalid or non-canonical base64url before AES-GCM decryption.
- [x] Added one page-level reference drop target that appears only while files are dragged over the Studio. It accepts multiple images over the canvas, prompt dock, or surrounding Studio chrome and retains native file-picker and clipboard alternatives.
- [x] Added a full-size per-reference viewer using the generation viewer's media-first layout. Each selected reference has an independent intent control, local metadata, original-image action, reversible prompt removal, arrow-key/toolbar navigation, and a selected-reference thumbnail rail.
- [x] Browser QA covered reference import/persistence, viewer intent persistence, project creation and membership, archive/restore, version history, console health, and a 390×844 no-overflow layout. Typecheck, lint, 115 tests, and the optimized production build pass.
- [ ] Reference-conditioned hosted generation remains unavailable until a runtime-verified adapter contract accepts image input. No current endpoint is falsely marked compatible and no selected reference is silently discarded.
- [ ] A true windowed/virtualized grid beyond bounded pagination and a live quota-consuming provider smoke record remain in later slices.

### Phase 1 — Local studio with real hosted generation

- [x] Scaffold the typed Next.js application, quality commands, compact app shell, and prompt-centered studio from an empty source tree. (2026-07-21: Task 1 foundation; `/studio` route, responsive empty stage/history rail/prompt dock, semantic tokens, and focused component test.)
- [ ] Add the isolated project-local SkillOpt tooling hook without making application builds or runtime behavior depend on SkillOpt internals.
- [x] Implement the minimal asset/version/edge/event schema, Dexie database, OPFS object store, and migrations. (2026-07-22: Task 2 typed domain; exact-prompt SHA-256 invariant, generation lifecycle, Dexie v1 transactional repository, and content-addressed OPFS storage.)
- [x] Implement the prompt dock, anchored model and preset-size popovers, reference picker modal, context sheet, element-collections modal, exact final-prompt preview, and confirmation policy. (2026-07-22: Task 3 controlled Zustand dock; Radix focus/dismissal layers, honest catalog/library empty states, real-file-only reference selection, deterministic visible context composition, and local prepared intent without a provider call.)
- [x] Implement Hugging Face OAuth, hosted Inference adapter, hosted Gradio Space adapter, and verified catalog UI. (2026-07-28: server-only PKCE/session handling, refreshable runtime catalog, access-class/health UI, and both hosted adapter boundaries are integrated.)
- [ ] Generate a real hosted image, validate/copy/hash it locally, create provenance, and show it in results/history. (2026-07-28: the explicit review-to-generation-to-local-provenance path is implemented and contract-tested; a live quota-consuming smoke test still requires a connected Hugging Face account.)
- [ ] Implement failure, quota, cancellation, retry, offline, keyboard, responsive, and accessibility states.
- [ ] Complete automated tests plus one documented live hosted smoke test. (2026-07-28: typecheck, lint, 103 unit/integration/component tests, production build, desktop/mobile browser interaction QA, and zero production dependency vulnerabilities pass; live hosted smoke and dedicated axe coverage remain.)

### Phase 2 — Structured prompts and reusable prompt assets

- [ ] Add typed prompt blocks, prompt templates, presets, recipes, version comparison, and explicit apply/revert.
- [ ] Preserve the user-authored source, composed preview, provider wrapper, and submitted prompt as distinct values.
- [ ] Add prompt asset pages, import/export, and lineage tests.
- [ ] Add the simple node workflow surface with approved semantic nodes, automatic layout, saved recipes, and an accessible linear editor; keep it separate from the default studio.

### Phase 3 — References, styles, and controlled variations

- [ ] Add first-class reference, style, character, product, and variation-profile assets.
- [ ] Expose only controls the chosen hosted endpoint supports; unavailable capabilities explain why.
- [ ] Add image-to-image/edit/variation routes only for runtime-verified hosted endpoints.

### Phase 4 — Batches, history, and comparison

- [ ] Add explicitly confirmed quota-aware batches, progress/cancel states, and partial-failure recovery.
- [ ] Add virtualized history, filters, pinning, and side-by-side comparison.
- [ ] Let users choose or annotate results; do not calculate a hidden “best” output.

### Phase 5 — Asset library and provenance

- [ ] Add all-kind library search/filter, asset details, immutable versions, relation editing, archive/restore, and safe cleanup.
- [ ] Add accessible list-based provenance with an optional visual graph.
- [ ] Complete portable, hashed project export/import.

### Phase 6 — Projects, sessions, collections, and search

- [ ] Add project workspaces, resumable work sessions, workspace snapshots, collections, notes, and cross-asset search.
- [ ] Restore layout, selection, prompt version, and history context without silently applying remote changes.

### Phase 7 — Context-aware chat

- [ ] Add chat assets with explicit asset/version attachments and citations.
- [ ] Chat may prepare commands and explain effects, but cannot mutate assets until the user applies a proposal.
- [ ] Cache and persist conversation/tool provenance without invoking on each keystroke.

### Phase 8 — Radial actions and expert workflow

- [ ] Add context-sensitive radial actions, normal menus, and command palette parity.
- [ ] Validate pointer, touch, keyboard, reduced-motion, and screen-reader operation.

### Phase 9 — Reversible agents

- [ ] Add manually invoked agents for prompt suggestions, tagging, grouping, comparison notes, and metadata assistance.
- [ ] Store outputs as cached proposals with inputs, model/provider, timestamp, confidence/limitations, apply, and revert.
- [ ] Add consent and usage limits for any agent action that consumes hosted quota.

### Phase 10 — Deployment, portability, and hardening

- [ ] Add incremental and selectively restorable backup sets, integrity manifests, orphan cleanup previews, and a user-controlled retention policy.
- [ ] Deploy to Netlify with environment separation, secure headers, observability, and provider timeout handling.
- [ ] Load-test large libraries and batches, audit dependency/security posture, and validate privacy/retention copy.

---

## 10. Contradictions, expensive requirements, and explicit resolutions

| Requirement/tension | Reality and decision |
|---|---|
| “All available free APIs” | No static list can be exhaustive: models, Spaces, schemas, pricing, quotas, and availability change continuously. Build a refreshable, timestamped catalog and call it “currently verified,” not “all.” |
| Free generation vs reliability/quantity | No verified hosted option is both unlimited and production-reliable. HF currently offers small monthly credits; ZeroGPU has small daily quotas; public Spaces can disappear. Surface this honestly and stop when quota is unavailable. |
| Real generation vs deterministic CI | The production product never fakes generation. Automated tests still require network stubs/recorded contracts; a separate live smoke test proves the hosted path. |
| Hosted-only vs privacy | Prompts and reference images leave the device and are processed under third-party terms. Show provider and privacy disclosure before first use and when switching providers. |
| Shared free token vs public deployment | One owner token would be rapidly exhausted and is unsafe. Each user connects their own Hugging Face account; tokens stay server-side. |
| Exact final prompt vs provider normalization | Providers may wrap or normalize input. Show the exact provider-bound text, hash it, and store both source composition and submitted payload metadata. |
| First-class everything vs Phase 1 speed | The schema supports every specified kind from the beginning, but Phase 1 UI exercises only the types needed for the working studio. Later slices add dedicated management UI. |
| Local-only persistence vs multi-device convenience | Automatic sync introduces a second identity, remote deletion semantics, conflicts, privacy exposure, and ongoing cost. Keep browser storage canonical and make backup/export/import explicit and reviewable. |
| Browser storage vs device failure | Origin storage can be cleared by the browser or user. Surface quota/persistence health, request durable storage explicitly, and make full portable backups prominent. |
| Netlify requests vs slow/sleeping providers | Public Spaces may cold-start beyond a serverless request window. Preserve the prepared work locally, use async polling when supported, time out clearly, and never report success before the image is stored. |
| Reversible context vs storage growth | Immutable versions and provenance consume space. Deduplicate by hash, virtualize reads, expose explicit cleanup, and never silently discard history. |
| Accessible drag/radial UX vs visual density | Dragging and radial menus cannot be the sole controls. Budget screen space for linear alternatives rather than treating them as later polish. |
| Krea-like prompt controls vs exact cloning | The supplied screenshots define the prompt-centered composition and transient layer behavior. The user explicitly requires the earlier Command Center colors, so a literal color clone would contradict the brief; preserve our palette while matching the interaction model. |
| Simple nodes vs low-level generation graphs | Node editors naturally expand into samplers, schedulers, execution planning, and arbitrary plugins. Limit the schema and UI to approved semantic nodes with automatic execution order; adding low-level nodes requires a new scoped plan. |
| Preset sizes vs provider-specific dimensions | Providers accept different pixel dimensions. Users choose only named aspect-ratio presets; adapters perform private mappings and provenance records actual dimensions. Some providers may be unavailable for a preset rather than exposing a manual pixel override. |
| Broad product scope | The supplied specification covers multiple substantial products: studio, asset DAM, chat, agents, and sync. The ten slices are deliberate; attempting the whole specification as one launch would be expensive and difficult to verify. |
| Requirements reference vs “reuse nothing” | `AGENTS.md` and the referenced documents remain authoritative descriptions of what to build. They do not authorize copying code, assets, visual implementations, or scaffolding from an earlier project. SkillOpt is the sole explicit exception. |

---

## 11. Technical risks

| Risk | Mitigation and decision trigger |
|---|---|
| Hosted endpoint volatility | Validate OpenAPI/model metadata, store schema hashes, health-check before submit, and disable incompatible endpoints without losing user work. |
| Free quota changes | Keep quotas as server-delivered metadata, show last verification, classify unknown as unavailable by default, and never promise quantity. |
| Model/Space licensing ambiguity | Record declared license/source; exclude unclear endpoints from the default catalog and require an experimental warning to expose them. |
| Token leakage or abuse | OAuth PKCE, narrow scopes, encrypted HttpOnly sessions, strict origin/CSRF controls, server-side calls, disconnect/revoke, and log redaction. |
| Malicious or malformed Space responses | Curated allowlist, HTTPS, schema validation, MIME sniffing, byte/pixel limits, safe decoding, and no returned HTML execution. |
| Long cold starts/timeouts | Abortable jobs, preserved local intent, retry without reauthoring, async polling where possible, and provider-specific timeout telemetry. |
| Local browser eviction | Request persistent storage, export support, storage meter/warnings, and never describe local browser storage as a backup. |
| Large-image memory pressure | Stream/bound blobs, thumbnail workers, object URL cleanup, capped parallel decoding, and browser memory E2E tests. |
| Asset/workflow graph growth | Indexed edges, paginated read models, no whole-graph render by default, a small fixed workflow-node vocabulary, and measured migration/query benchmarks. |
| Sync conflict/data loss | Append-only versions, idempotent outbox, content hashes, conflict branches, RLS tests, and export before destructive migration. |
| Dependency/provider SDK churn | Keep SDKs inside adapters, pin lockfile versions, add contract tests, and use Renovate/Dependabot with human-reviewed updates. |
| Terms/privacy drift | Link source terms in the catalog, date policy checks, minimize retained remote metadata, and provide export/delete controls before cloud launch. |
| Accidental legacy reuse | Start from an empty source tree, document every third-party dependency, keep SkillOpt isolated, and add a source/dependency audit to Phase 1 review. |

---

## 12. Phase 1 acceptance criteria

Phase 1 is accepted only when all items below are true:

- [x] The repository contains the planned Next.js/TypeScript application and documented local setup; no Supabase/Neon connection is required.
- [ ] All application code, UI, schemas, styling, and assets were created for this repository from scratch; a review finds no copied prior-project implementation.
- [ ] SkillOpt is the only approved prior-project reuse, is isolated behind project-local tooling, and is absent from the browser production bundle unless a later user-approved product requirement explicitly changes that boundary.
- [ ] `/studio` renders a prompt-centered workspace at desktop width and a usable reflowed layout at 320 CSS pixels, using the previous graphite/teal/blue/acid-lime color system.
- [x] A user can write/edit a prompt and open model, references, preset size, context, and element-collection settings directly from the prompt dock without a permanently visible inspector.
- [x] Short choices open as anchored popovers; reference/element browsing opens as a modal overlay; context opens as a side sheet; every layer closes with Escape and restores focus correctly.
- [x] Size selection exposes only Square (1:1), Portrait (4:5), Story (9:16), and Landscape (16:9) presets. No pixel dimensions or quality selector are visible or accepted.
- [x] A user can choose only supported normalized controls, inspect the exact final provider-bound prompt, and explicitly generate.
- [x] The submitted prompt hash equals the displayed final-prompt hash; a mismatch blocks submission.
- [x] Hugging Face OAuth uses PKCE and `openid profile inference-api`; the token is unavailable to browser JavaScript and redacted from logs.
- [x] The provider picker lists only runtime-verified hosted endpoints enabled by the default free-access policy, with access class, capability, health, and last-checked time.
- [ ] At least one successful real image is generated through a hosted Hugging Face route during acceptance testing using free credit or free hosted quota available at that time.
- [x] A second hosted path—the public Gradio Space adapter—is contract-tested and either passes a live smoke test or is visibly disabled with its current reason; no fake result replaces it.
- [x] Self-hosted endpoints, local models, model downloads, dedicated endpoints, and custom GPU/server configuration are absent from UI and production configuration.
- [x] If every endpoint is sleeping, incompatible, rate-limited, or out of quota, the app explains the reason, preserves the prepared work, and offers refresh/retry or connect-account actions.
- [x] Provider output is validated, copied locally, hashed, stored in resilient local object storage, and represented by an image asset/version before the UI reports completion.
- [x] Prompt, generation run, output image, provider/model/Space identity, references, controls, and provenance edges survive reload.
- [ ] Editing a saved prompt creates a new immutable version; the previous version remains inspectable.
- [x] There is no production mock-generation adapter, environment flag, or selectable fake provider.
- [x] No sampler, scheduler, execution schedule, pixel-size input, quality selector, or automatic-best-image control is present. If the Phase 2 workflow editor is pulled into Phase 1, it contains only the approved simple semantic nodes and an accessible linear equivalent.
- [x] Quota-consuming bulk behavior is absent from Phase 1; single generation states the quota owner and privacy implication.
- [ ] Keyboard-only users can compose, order/remove references, choose a provider, inspect the final prompt, generate, cancel where supported, inspect a result, and revisit history.
- [ ] Drag interactions have non-drag alternatives; focus, dialogs, status announcements, contrast, reduced motion, zoom, and narrow reflow pass the accessibility checklist.
- [ ] Provider errors for authentication, insufficient credit, quota/rate limit, gated model, schema change, timeout, unsafe response, and provider failure have distinct recovery copy.
- [ ] Unit, persistence, adapter-contract, component, E2E, axe, typecheck, lint, and production build checks pass.
- [ ] A live smoke-test record captures date, endpoint, model/Space, schema hash, duration, output type/dimensions, and free-access class without storing secrets or private prompts.
- [x] No application code silently deletes, overwrites, pays, syncs remotely, or applies an agent proposal.

---

## 13. Authoritative references and change-sensitive research

Repository sources:

- `AGENTS.md`
- `docs/PRODUCT_SPEC.md`
- `docs/DIAGRAMS.md`
- `docs/DESIGN_DIRECTION.md`
- `prompts/INITIAL_BUILD_PROMPT.txt`

External sources checked on 2026-07-16:

- [Next.js App Router documentation](https://nextjs.org/docs/app)
- [Hugging Face Inference Providers](https://huggingface.co/docs/inference-providers/index)
- [Hugging Face Inference Providers pricing](https://huggingface.co/docs/inference-providers/pricing)
- [Hugging Face text-to-image providers](https://huggingface.co/docs/inference-providers/tasks/text-to-image)
- [Hugging Face OAuth and `inference-api` scope](https://huggingface.co/docs/hub/oauth)
- [Hugging Face Gradio Space API endpoints](https://huggingface.co/docs/hub/spaces-api-endpoints)
- [Hugging Face ZeroGPU quotas](https://huggingface.co/docs/hub/spaces-zerogpu)
- [Replicate billing and limited free models](https://replicate.com/docs/topics/billing/)
- [fal sandbox restrictions](https://fal.ai/docs/documentation/model-apis/sandbox)
- [Together billing credits](https://docs.together.ai/docs/billing-credits)
- [WaveSpeed pricing behavior](https://wavespeed.ai/docs/how-pricing-works)
- [WCAG 2.2 dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)

Pricing, quotas, supported providers, licenses, and public Space contracts are intentionally treated as volatile runtime data. Re-check them at implementation and release time.
