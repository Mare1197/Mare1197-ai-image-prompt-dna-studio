# Architecture

Last updated: 2026-07-31  
Status: Phase 20 integration and verification complete

## Repository strategy

The working Next.js application remains in `src/`. New framework-independent modules are added incrementally:

```text
/
├── src/                         # existing application
├── packages/
│   ├── compatibility-engine/    # implemented
│   ├── generation-history/      # implemented
│   ├── positive-reframing/      # implemented
│   ├── preset-engine/           # implemented
│   ├── prompt-composer/         # implemented
│   ├── prompt-dna/              # implemented
│   ├── prompt-history/          # implemented
│   ├── prompt-quality/          # implemented
│   ├── provider-adapters/       # implemented
│   ├── reference-engine/        # implemented
│   ├── result-feedback/         # implemented
│   ├── shared-types/            # implemented
│   ├── validation/              # implemented
│   ├── variation-engine/        # implemented
│   └── workflow-engine/         # implemented
├── database/                    # implemented
├── banks/                       # framework implemented; content phased
└── docs/
```

The packages are path-aliased TypeScript modules. They do not need independent publishing manifests yet.

## Dependency rules

- Prompt DNA imports only shared types, validation, and Zod.
- Prompt DNA cannot import React, Next.js, Dexie, OPFS, provider SDKs, or bank content.
- Database modules cannot contain React or prompt-writing logic.
- Bank content cannot import UI or database adapters.
- Provider adapters cannot mutate Prompt DNA.
- UI components do not own persistence queries, provider transport, or
  compatibility rules. Feature-local source/service modules connect UI to
  framework-independent packages and `StudioStorage`.

## Implemented Prompt DNA package

```text
packages/prompt-dna/src/
├── address.ts       # stable entity-aware addresses
├── create.ts        # partial factory
├── diff.ts          # stable semantic diffs
├── entities.ts      # immutable entity add/remove
├── inherit.ts       # parent-child branching
├── migrate.ts       # schema migration
├── mutate.ts        # lock/scope-aware patches
├── schema.ts        # strict Zod boundaries
├── serialize.ts     # validated import/export
├── summarize.ts     # provider-neutral summary
├── types.ts         # model and operations
└── validate.ts      # structural and semantic validation
```

Subjects use stable IDs:

```ts
type DnaAddress =
  | { scope: "document"; path: DnaFieldPath }
  | { scope: "human"; id: HumanId; path: DnaFieldPath }
  | { scope: "creature"; id: CreatureId; path: DnaFieldPath }
  | { scope: "vehicle"; id: VehicleId; path: DnaFieldPath };
```

Document paths into entity arrays are invalid. Exact locks block overlapping mutations. Approximate locks remain recorded but permit explicit changes. Change-only operations must remain under an approved stable address.

## Validation boundaries

Zod handles structural trust boundaries. Semantic validation adds duplicate-ID detection, address resolution, stable entity enforcement, adult-only editorial wardrobe rules, and entity dependency checks.

Disallowed footwear is not representable by the valid sole-profile union. Imported platform/thick/chunky/lug equivalents fail validation rather than being silently rewritten.

Prompt DNA adapter selection is limited at the type and schema boundaries to
`universal`, `chatgpt-images`, and `nano-banana-pro`. Existing Hugging
Face/Gradio implementation files are legacy code and must not become dependencies
of Prompt DNA; Phase 19 replaced that production provider surface.

## Implemented bank loading strategy

Bank schemas, registry metadata, search indexes, and entry datasets remain
separate. The registry exposes category manifests without importing entry
payloads. A consumer loads one category module on demand, validates its records,
and builds or reads category-scoped search and alias indexes. Built-in content
is immutable and versioned; user content is stored through repositories and
merged only at query boundaries. UI routes and Prompt DNA never import the
complete bank corpus.

`BankRegistry` caches one dynamic category module at a time.
`BankSearchIndex` is constructed for the loaded category only.
`BankCatalog` merges validated built-ins with repository-backed user entries
and favorite overlays, rejecting ID collisions. Transfer files contain only
user-created entries and are fully validated before a transactional write.

Visual, character/wardrobe, creature, pose, and vehicle data are split into
small category modules. Vehicle base records, modification records, wraps,
liveries, decals, placement options, aliases, presets, and reframing rules
remain separate records. Bank content can populate Prompt DNA but cannot mutate
it directly; Phase 7 engines consume both through explicit inputs.

## Implemented persistence design

`database/contracts` exports an aggregate `StudioStorage` with specialized repositories for projects, prompts, prompt versions, Prompt DNA, banks, presets, characters, creatures, vehicles, references, results, workflows, settings, and audit records.

It also provides a transaction-scoped view:

```ts
interface StudioStorage {
  transaction<T>(
    work: (storage: StudioStorageTransaction) => Promise<T>,
  ): Promise<T>;
}
```

Implemented adapters are in-memory, bounded browser storage, and
IndexedDB/Dexie. A hosted adapter remains optional later. Binary `ObjectStore`
stays separate. Multi-record metadata actions commit through one transaction.

```text
database/
├── adapters/       # memory, browser Storage, IndexedDB
├── backups/        # hashed portable snapshots
├── contracts/      # repositories and StudioStorage
├── migrations/     # ordered schema upgrades
├── schema/         # record and snapshot types
├── seeds/          # idempotent category seeds
├── tests/          # adapter and recovery contracts
└── validation/     # storage trust boundaries
```

Mutable records use optimistic revisions. Prompt versions, Prompt DNA snapshots,
and audit events are append-only. The IndexedDB adapter uses the Dexie v3
`studioRecords` and `studioMetadata` tables and rejects stale cross-instance
writers.

## Build isolation

`NEXT_DIST_DIR` can select a simple project-local generated directory. Default behavior remains `.next`; this avoids terminating unrelated running Node processes during verification.

## Compatibility and reframing

`packages/compatibility-engine` accepts Prompt DNA and an optional, already
loaded bank-entry slice. It never loads the global bank corpus, queries
storage, renders UI, or composes provider prompts. Analysis returns stable
diagnostics, immutable repair operations, and optional branch proposals.
Repair application delegates schema and exact-lock enforcement to
`mutatePromptDNA`.

Conflict precedence is exact lock, approximate lock, selection priority,
lower-value removal, branch proposal, then explicit user decision when the
central goal would otherwise change. `packages/positive-reframing` converts
exclusions and diagnostics into direct approved visual instructions and
rejects negative command phrasing at its output boundary.

## Prompt composition

`packages/prompt-composer` validates DNA, performs compatibility analysis
against an injected loaded bank slice, and refuses unresolved diagnostics.
Successful composition returns a marked `CLEAN_RENDER_PROMPT` plus concise,
detailed, and structured representations. It never reads `originalPrompt`,
timestamps, storage, React state, or provider adapters.

Subject clauses are ordered by role while human, creature, and vehicle sections
remain distinct. Vehicle paint, wrap, livery, decals, and wheels remain
explicitly labeled. Bank IDs resolve through injected entries; provider naming
and prohibited footwear wording are rejected at the final clean-prompt
boundary.

## Prompt history

`packages/prompt-history` is a service over `StudioStorage`. Immutable
`prompt-version` and `prompt-dna` records own authored content; a version-scoped
`settings` record owns mutable title, favorite, rating, and notes. The mutable
prompt head is the sole active-version pointer, so selecting an old version
does not rewrite saved content.

Human-readable labels (`0P`, `V1`, `V1-Cinematic-1`) are prompt-local. Physical
repository IDs include the prompt ID to prevent cross-prompt collisions.
Restore and duplicate always append a new version. History views aggregate the
three storage records and derive active state; the immutable record's legacy
`state` field is not used as mutable truth.

## Phase 11 reference engine

`packages/reference-engine` owns reference roles, state transitions, target
policies, extraction proposals, and conflict analysis. It accepts Prompt DNA
and reference metadata as explicit inputs and does not upload files, render UI,
or call a vision provider. Reference registration records an asset version and
optional prompt-version link; include/ignore state, priority, weight, crop,
focus regions, roles, lock, and notes stay independently editable.

Extraction is proposal-first. `proposeReferenceExtractions` validates a
candidate target against the reference role, active state, conflicts, and DNA
locks. `applyReferenceExtractions` applies only explicitly selected ready
proposals through Prompt DNA mutation and cannot overwrite unrelated or
exact-locked addresses. `src/features/references/reference-workspace-source.ts`
is the application source boundary; the React workspace consumes that
interface rather than storage directly.

## Application and feature boundaries

The Phase 12 shell preserves the existing Next.js application while exposing
focused routes for Studio, Prompt DNA, references, banks, presets, history,
results, feedback, workflows, and the design lab. Layout state lives in
`src/features/workspace/workspace-store.ts`; visual components receive data and
commands from feature source/service modules:

```text
route/page
  -> feature workspace component
  -> feature source/service interface
  -> framework-independent package and/or StudioStorage
  -> in-memory, browser, or IndexedDB adapter
```

The permanent navigation is compact. The contextual left panel and bottom
prompt dock are resizable and pinnable/collapsible; there is no permanent right
inspector. Theme, reduced-motion preference, panel sizes, bank interactions,
bank/history filters, preview preferences, and per-route scroll positions are
persisted without placing persistence calls in visual components.

`src/features/studio/studio-prompt-engine.ts` is the canonical rough-input
boundary. It creates valid DNA, composes the active clean prompt, and returns a
reviewable result. Working notes and raw source text are never substituted for
the composition's `CLEAN_RENDER_PROMPT`.

## Prompt DNA state and subject lifecycle

`packages/prompt-dna/src/state.ts` exposes generic state operations for every
populated stable address. `listPopulatedDnaStateTargets` emits document, human,
creature, and vehicle descriptors without using array indices;
`readDnaTargetState` resolves inherited ancestor state; and
`applyDnaTargetState` updates lock, change, randomization, and exclusion
metadata without changing the addressed value. The Prompt DNA workspace renders
these descriptors as an accessible state matrix and recomposes the clean prompt
after accepted DNA edits.

Character and creature profiles use
`src/features/banks/subject-profile-lifecycle.ts` as an application service.
Validated bank entries are mapped to strict, versioned subject-profile
payloads and saved to `storage.characters` or `storage.creatures`. Reload and
apply operations validate the stored payload again, add the correct entity kind
to active Prompt DNA, optionally add an exact identity lock, and persist the
updated DNA. Human and creature repositories and schemas remain distinct.

## Presets, quality, results, and feedback

`packages/preset-engine` defines partial presets as stable-address patch sets.
Composition and recipes retain their source preset IDs. Preview and apply share
the same lock-aware mutation boundary; unrelated fields and exact locks are
preserved. Import/export uses a versioned, user-reviewable preset-library
format. `src/features/presets/preset-workspace-source.ts` owns the repository
integration.

`packages/prompt-quality` derives a score and actionable lint/repair issues from
validated DNA and composer output. It cannot bypass compatibility or footwear
boundaries.

`packages/generation-history` stores generated result metadata through
`StudioStorage.results` and preview/compare preferences through
`StudioStorage.settings`. Its controller owns deterministic preview sizing,
adaptive column counts, keyboard viewer movement, two/four-item comparison,
and prompt-text diffs. Results can be annotated or explicitly converted to
reference/preset records; no automatic winner is selected.

`packages/result-feedback` evaluates only criteria applicable to the result's
DNA, including sole thickness, independent vehicle layers, subject separation,
scene direction, and technical/creative quality. It proposes the smallest
eligible correction, optional successful-field locks, and scoped lessons with
observation-based confidence. Creating a next iteration is explicit and
delegates to variation and history boundaries so the feedback branch remains
linked to its immutable parent. The result-feedback source persists reviews,
lessons, and audit events outside React.

## Workflows and audit

`packages/workflow-engine` intentionally supports only the five semantic node
kinds: Prompt, References, Context/Style, Generate, and Results. The ordered
list is the canonical accessible editor; visual ordering does not change the
execution model. `WorkflowService` persists schema-validated snapshots through
`StudioStorage.workflows`, requires an explicit approval before generation,
stores reviewable prompt/DNA proposal diffs, and records every transition in
`StudioStorage.audit`. Undo, redo, and restore append a new revision rather
than silently rewriting history.

## Provider boundary

`packages/provider-adapters` is the only model-specific composition boundary.
It accepts a complete `PromptComposition`, a named aspect-ratio preset, bounded
output count, and bounded reference bytes. It supports only
`chatgpt-images` and `nano-banana-pro`; provider payload construction and
dimension mapping stay private to each adapter.

The generation API requires explicit confirmation, the complete active
`CLEAN_RENDER_PROMPT`, its checksum, and one approved provider ID. It rejects
reviewed-text/checksum mismatches and verifies that the prepared provider
request contains the identical clean prompt before transport. Credentials are
read server-side. With no usable credentials, the catalog and Studio remain in
prompt-only mode and return an honest unavailable response instead of exposing
a mock provider. Inherited Hugging Face routes and dependencies remain
disconnected legacy code and are not reachable from the approved catalog or
generation adapter registry.

## Persistence integration and recovery

Phase 20 retains the independent `StudioStorage` schema and adapters while
connecting feature sources to the IndexedDB implementation. Workspace backup
schema 3 adds `studioRecords` and `studioMetadata` to existing asset metadata
and content-addressed binaries; schema 2 imports migrate with empty Studio
collections. Merge restore rejects conflicting immutable records, while replace
restore is an explicit caller choice. The lower-level portable Studio snapshot
schema remains independently versioned at 1.

Workspace layout preferences use the bounded local key
`prompt-dna-studio:workspace-v1`. Domain records, Prompt DNA, references,
profiles, presets, results, feedback, lessons, workflows, and audit events stay
behind repository interfaces and are included in the structured backup path.
A hosted storage adapter remains optional and can be added without changing
Prompt DNA or feature components.

## Verification boundary and remaining integration limits

Phase 20 verification covers 60 Vitest files and 314 tests, strict TypeScript,
ESLint, an isolated production build, and 40/40 Playwright checks across
desktop and narrow layouts, keyboard/focus behavior, reduced motion, and
overflow. Live provider smoke tests were not run because no user credentials
were supplied. Reference extraction is deterministic and proposal-based; a
future vision adapter may supply candidates through the existing interface.
