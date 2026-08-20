# Studio database module

This module owns Prompt DNA Studio metadata persistence. It contains no React
components, prompt composition, bank datasets, or provider-specific request
logic.

## Public boundary

Import `StudioStorage` and records from `database/index.ts` or the
`@studio/database` alias. Repositories cover projects, prompts, immutable prompt
versions and DNA snapshots, bank metadata/user entries, presets, characters,
creatures, vehicles, references, results, workflows, settings, and audit
records.

All mutable records use optimistic revisions. Prompt versions, Prompt DNA
snapshots, and audit records are append-only. Multi-record changes use
`storage.transaction`.

## Adapters

- `InMemoryStudioStorage`: deterministic development and contract tests.
- `BrowserStudioStorage`: bounded metadata persistence through a versioned
  `Storage` envelope. It never stores image bytes.
- `IndexedDbStudioStorage`: structured durable metadata in Dexie/IndexedDB,
  including cross-instance stale-writer detection.

Binary objects continue through the separate `ObjectStore` boundary.

## Recovery

Backups contain a migrated, validated database snapshot and SHA-256 payload
hash. Restore supports merge-with-conflict-rejection or explicit replacement.
Invalid backups leave active data unchanged.

## Seeds and migrations

Database migrations are ordered by schema version. Category seeds have explicit
IDs and versions, are transactional and idempotent, and never overwrite
conflicting user records.
