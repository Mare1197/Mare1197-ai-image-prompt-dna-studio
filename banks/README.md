# Prompt DNA content banks

Bank schemas and runtime logic are separate from both built-in datasets and
database adapters.

- `schemas/`: shared and specialized entry boundaries
- `registry/`: category manifests and cached lazy loading
- `indexes/`: category-scoped search and alias indexes
- `catalog/`: built-in/user query merge
- `user/`: optional `StudioStorage` bridge for user entries and favorites
- `transfer/`: validated user-entry import/export
- `core/`: built-in category modules; Phase 3 contains representative fixtures

Listing manifests never imports entry modules. Consumers load one
`bank/category` pair, validate it, then build a scoped index. Built-ins cannot
claim `isUserCreated` and user imports cannot overwrite built-in IDs.

Large approved datasets are populated only in Phases 4–6.
