# Known Issues

Last updated: 2026-07-31

## External verification

- Live ChatGPT Images and Nano Banana Pro smoke tests were not run because no
  user credentials were available. Prompt-only mode is the verified fallback.
- No production deployment or remote push has been performed.

## Technical debt

- Disconnected legacy Hugging Face routes, authentication code, adapters, and
  dependencies remain in the tree. They are excluded from the production
  catalog and generation route but should be removed in a focused cleanup.
- Reference-to-DNA extraction is deterministic and proposal-based; no vision
  provider currently performs automatic image understanding.
- A hosted database adapter is not implemented. It remains optional because
  core services depend on `StudioStorage`, not a concrete provider.
- The shared stylesheet remains large and can be split by feature during
  maintenance without changing behavior.

## Intentional boundaries

- Provider generation is unavailable without server-side credentials; the
  Studio does not expose a fake production generator.
- Historical results created before feedback snapshots may not contain every
  field required for full result-learning analysis.
- Common preset fields are editable in the current preset UI; imported
  structured presets and the engine support additional subject-level fields.
- Reference extraction does not overwrite exact locks or unrelated Prompt DNA,
  even when that means returning a proposal requiring user review.

## Build environment

The final production build passed with an isolated Next.js output directory.
Use `NEXT_DIST_DIR` if another local process holds the default `.next` files;
do not terminate unknown processes solely to clear the directory.
