# Data Model

Last updated: 2026-07-31  
Implemented schemas: Prompt DNA v1, Studio snapshot v1, workspace backup v3

## Version domains

Prompt DNA schema, database schema, and bank content versions advance independently.

## Prompt DNA

`PromptDNA` contains document/project/version identity, original prompt, goal, human/creature/vehicle subjects, visual-direction sections, references, reframing records, directives, change requests, exclusions, variation lineage, adapter metadata, named output settings, extensions, and timestamps.

Missing advanced sections use `null` or empty arrays, so partial DNA remains valid.

## Subjects

`HumanSubjectDNA` contains stable identity, explicit adult status, appearance, wardrobe, allowed footwear, pose, and subject styles. Adult editorial garments require `adultStatus: "adult-confirmed"`.

Valid footwear has a heel, low-profile sneaker, flat, or other allowed silhouette with only thin or standard-low soles. Platform, thick, chunky, dad-sneaker, wedge, lug, bulky hiking, and oversized-foam values fail the schema.

`CreatureSubjectDNA` contains creature identity/type, anatomy, scale, surface, pose, and styles. Its strict schema has no human wardrobe, footwear, or adult fields.

## Vehicles

`VehicleDNA` keeps base identity, modification, wheels, paint, wrap, livery, decals, and styles independent. Modification supports stock, street, drift, track, widebody, show-car, heavily modified, custom luxury, and futuristic values.

The vehicle bank uses discriminated base-vehicle and modification records.
Built-in base records identify manufacturer, model, generation, production
years, and aliases. Modification records expose one approved tuning level.
Wrap, livery, decal, and placement entries are distinct bank types, so a lock
or change-only scope can address one visual layer without flattening the
others. Generic and reference-led vehicles use the same Prompt DNA shape.

## Directives

```ts
interface DnaDirective {
  id: string;
  target: DnaAddress;
  lock: "none" | "approximate" | "exact";
  change: "preserve" | "flexible" | "regenerate";
  randomization: "disabled" | "allowed" | "required";
  priority: number;
  expectedValueHash: string | null;
  reason: string | null;
}
```

Addresses use stable entity IDs, not array positions.

Exclusions identify a bank entry, category, term, or property and record user/policy/compatibility source plus hard/soft behavior. Requested changes have explicit scopes and change-only/prefer/explore modes.

## References

References support multiple roles, priority, weight, normalized crop/focus regions, include/ignore, locks, notes, and accepted DNA target mappings. Analysis remains proposal-first.

## Operations and lineage

Field patches and entity operations are immutable. Success returns a new document plus before/after changes; failure returns the original without partial state.

Inherited DNA records parent IDs, branch name/number, and changed, preserved, and locked addresses. The parent is never modified.

Serialization validates before export. Restoration validates untrusted JSON. Locks, exclusions, and randomization round-trip. Legacy v0 migrates deterministically to v1; unsupported versions fail clearly.

`modelAdapter.adapterId` is restricted to `universal`, `chatgpt-images`, or
`nano-banana-pro`. Provider-specific request details never enter the universal
DNA document.

## Bank entries

Every bank entry uses the common identity, category, descriptive prompt,
search/alias, compatibility/conflict, strength, lockability, randomization,
source/favorite, version, and timestamp fields. Specialized `data` schemas
cover visual direction, adult-safe wardrobe/footwear, creatures, vehicles,
wraps, liveries, decals, poses, presets, reframing, and aliases.

Built-in entry modules require `isUserCreated: false`. User transfer files
require `isUserCreated: true` and persist as separate `BankRecord` rows.
Favorites are user settings overlays, not mutations to built-in files.

## Persistence records

- projects
- prompts and prompt versions
- Prompt DNA snapshots
- bank user entries/metadata
- presets
- characters and creatures
- vehicles
- references
- results and feedback
- workflows
- settings
- audit records

Existing asset heads, immutable versions, edges, events, generation runs, and binary objects remain reusable physical foundations.

Every Studio record has `id`, `kind`, positive `revision`, timestamps, and an
optional archive timestamp. Projects, prompts, and prompt versions have typed
relationship fields. Prompt DNA snapshots carry a fully validated `PromptDNA`
document. First-class data records retain a JSON-safe persistence envelope;
phase-specific services validate typed reference, preset, profile, result,
feedback, workflow, and settings payloads at repository boundaries.

Mutable updates require the observed revision and advance exactly once.
Prompt-version, Prompt-DNA, and audit records are append-only. Transactions
defer relationship validation until the complete unit of work is assembled,
then atomically validate prompt/project/version/DNA references.

Portable database snapshots use schema version 1. Browser storage wraps that
snapshot in a bounded envelope; IndexedDB stores structured rows by
`[kind+id]`. Backups add a format version and SHA-256 payload hash. Bank seeds
record an idempotency marker by seed ID and version.

## Compatibility reports

A compatibility report contains diagnostics, optional repairs, and branch
proposals. Diagnostics identify stable DNA targets, involved bank entries,
severity, chosen resolution, explanation, auto-repair status, and whether a
central-goal decision is required. A repair is an explained DNA patch and is
applied through the existing immutable mutation boundary. Branch proposals
record the mutually valuable selections to preserve in each child; Phase 10
creates the actual history branches.

Positive reframing returns normal `PositiveReframeRecord` values with proposed
status. Original restrictions remain auditable while only direct positive
instructions are eligible for composition.

## Prompt composition result

`PromptComposition` is marked with `kind: "CLEAN_RENDER_PROMPT"` and records the
DNA ID, selected concise/detailed mode, exact clean prompt, both copy variants,
structured text, ordered sections, preserved lock targets, and accepted
reframing IDs. Composition errors carry compatibility diagnostics or a safety
boundary reason; no partial render prompt is returned.

## Prompt history records

Each logical history version combines an immutable `PromptVersionRecord`, one
immutable `PromptDnaRecord`, and a mutable version-scoped `SettingsRecord`.
The logical view exposes label/title/parent, clean prompt, DNA, adapter,
references, locks, meaningful changed fields, rating, favorite, notes,
restore/duplicate provenance, and timestamps. Volatile `activeVersionId`,
`updatedAt`, and variation metadata are excluded from authored-field diffs.

`PromptRecord.activeVersionId` is the only mutable active pointer. Physical
version IDs use `<promptId>::<label>` while the reader-facing `versionId`
retains `0P`, `V1`, or a named branch label.

## Effective field state

Every populated stable DNA address can expose this derived state:

```ts
interface DnaTargetState {
  lock: "none" | "approximate" | "exact";
  change: "preserve" | "flexible" | "regenerate";
  randomization: "disabled" | "allowed" | "required";
  excluded: boolean;
  inherited: boolean;
  targetExists: boolean;
}
```

`DnaStateTargetDescriptor` supplies a stable key, `DnaAddress`, group, label,
and nesting depth for the UI. A state patch changes directive/exclusion
metadata only. Ancestor directives apply to descendants, exact locks have the
strongest effective value, and hard policy exclusions are retained. Entity
descriptors use human, creature, and vehicle IDs rather than array indexes.

## Reference engine records

`ReferenceEngineState` combines one Prompt DNA document with
`ReferenceVersionLink[]`. Each link records the local reference asset ID,
immutable asset-version ID, reference ID, and optional prompt-version ID. The
corresponding `PromptDNAReference` owns roles, priority, weight, crop, focus
regions, include/ignore state, lock, notes, and accepted target mappings.

Extraction candidates are untrusted proposals with a reference version, role,
stable target, JSON-safe value, confidence, and explanation. The engine derives
`ready`, `warning`, or `blocked` proposals plus issue codes. An apply result
records selected proposal IDs, immutable DNA changes, and surfaced issues; it
does not imply that an image-analysis model ran. The current candidate source
is deterministic and replaceable through this proposal interface.

## Subject-profile records

Character and creature profiles are separate `CharacterRecord` and
`CreatureRecord` rows. Both use subject-profile payload schema version 1 and
record the source bank entry ID/version, exact-identity-lock option, and a
complete typed subject template.

- A character payload contains a `HumanSubjectDNA`, its `adultOnly` marker,
  and must preserve confirmed-adult status when required.
- A creature payload contains a `CreatureSubjectDNA` and the literal
  `graphicGore: false`.

Profile load validates the envelope, source identity, subject kind, adult/gore
boundary, and Prompt DNA entity schema before use. Applying a profile creates a
new stable entity ID, preserves an existing exact identity lock, optionally
adds a new exact identity directive, and persists the active DNA through the
injected `ActivePromptDnaPersistence` interface.

## Presets and recipes

`PresetDefinition` is a named, tagged partial DNA operation set with explicit
stable targets and timestamps. `PresetRecipe` is an ordered list of enabled
preset IDs. Composition produces a `ComposedPreset` with all source preset IDs;
application reports each accepted operation and each lock, safety, scope,
rejection, or no-op issue.

Preset library transfer uses:

```ts
interface PresetLibraryExport {
  format: "prompt-dna-preset-library";
  version: 1;
  exportedAt: IsoDateTime;
  presets: PresetDefinition[];
  recipes: PresetRecipe[];
}
```

The engine rejects structural/root identity changes, preserves exact locks, and
cannot mutate outside declared targets. Built-in presets and repository-backed
user presets share the engine but retain separate source metadata.

## Generation results and preview preferences

`GenerationHistoryItem` records result/batch and asset-version identity,
prompt-version and DNA identity, the exact clean render prompt, approved
provider/model, named preset size, favorite, rating, notes, and creation time.
Items persist as `ResultRecord` rows; batch views group by `batchId` without
creating an automatic winner.

`PreviewPreferences` contains a clamped preview size and at most four compare
IDs and persists as a versioned `SettingsRecord`. Viewer state is an ordered ID
list plus active ID. Prompt comparison stores before/after values and common
prefix/suffix lengths so the UI can render an exact text diff.

## Result feedback and learning

`ResultFeedback` records applicable criteria, explicit success/failure/not-
applicable assessments, the smallest eligible correction, successful-field
lock suggestions, project/preset/model context, source DNA, parent version, and
creation time. Criteria cover human identity and wardrobe, footwear and sole
thickness, creature type/scale/anatomy, subject separation, independent vehicle
layers, scene direction, and technical/creative quality.

A `FeedbackLesson` has one global, project, preset, or model scope; success and
failure counts; source feedback IDs; and a confidence label/score derived from
observation count and consistency. Lessons remain proposals until the user
records them. `LinkedFeedbackBranch` joins the saved feedback, a
lock/scope-aware variation, and the appended immutable history version.
Feedback reviews and learned lessons use typed payloads in settings records;
creation of a branch also emits an audit record.

## Workflow state

`WorkflowDefinition` contains only ordered nodes of kind `prompt`,
`references`, `context-style`, `generate`, or `results`. A `WorkflowState`
contains the validated definition, run status, current index, approvals,
monotonic revision, past/future snapshots, and timestamps.

Approvals distinguish quota-consuming generation from a proposed DNA/prompt
change and retain the exact review summary, DNA diff, before/after prompt, and
resolution timestamps. Restore points reference a specific source revision and
history index so stale restoration attempts fail. Each persisted workflow
transition has a matching append-only `AuditRecord`; undo, redo, and restore
create new workflow revisions.

## Provider request model

`ProviderPrepareInput` accepts only a complete `PromptComposition`, one named
size preset, an output count, and bounded reference bytes. A
`PreparedProviderRequest` records the approved provider/model, exact clean
prompt, named preset, output count, reference IDs, and private provider payload.
`ImageProviderId` is restricted to `chatgpt-images` or
`nano-banana-pro`.

The API request also carries the active composition checksum and explicit user
confirmation. Both values are validated before adapter preparation, and the
prepared prompt must equal `PromptComposition.cleanRenderPrompt`. Connection
state contains only provider availability, label, and disabled reason;
credentials are server-only and are never stored in Prompt DNA or browser
workspace preferences.

## Workspace preferences

The local workspace preference document is versioned by its storage key
`prompt-dna-studio:workspace-v1` and contains:

- navigation, contextual-panel, and prompt-dock open/size/pin state
- one of five themes and the reduced-motion preference
- per-bank-entry selected/locked/excluded interaction state
- bank category/search/favorite/user filters
- history view/search/version/rating filters
- per-route scroll positions

Generation preview size and compare IDs remain domain settings in
`StudioStorage`; the layout document does not contain prompt or provider
credentials. Corrupt or out-of-range preference fields fall back independently
to safe defaults.

## Backup integration and migrations

The full workspace backup format is
`ai-image-command-center-backup`, schema version 3. In addition to immutable
asset heads/versions/edges/events, generation runs, workspace metadata, and
content-addressed binaries, it includes structured `studioRecords` and
`studioMetadata`. Schema version 2 remains import-compatible and migrates with
empty Studio collections.

Merge restore rejects conflicting assets, versions, edges, events, runs, and
Studio record IDs without overwriting active data. Existing mutable metadata
keys are retained during a merge. Replace restore clears the explicitly scoped
local tables only after the caller chooses replace mode. The portable hashed
Studio snapshot and Prompt DNA migrations remain independently versioned so a
workspace backup version change does not force a DNA schema change.
