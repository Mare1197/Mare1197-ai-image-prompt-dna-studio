# AI Image Generation Command Center

## Authoritative project documents

Before planning or implementing significant work, read:

1. `docs/PRODUCT_SPEC.md` — authoritative requirements and acceptance criteria.
2. `docs/DIAGRAMS.md` — architecture, workflows, states, and relationships.
3. `prompts/INITIAL_BUILD_PROMPT.txt` — initial implementation direction.

If instructions conflict, use this priority:

1. The user's latest instruction
2. `docs/PRODUCT_SPEC.md`
3. `docs/DIAGRAMS.md`
4. `prompts/INITIAL_BUILD_PROMPT.txt`

## Non-negotiable product rules

- Do not implement node-based workflows.
- Do not expose sampler or scheduler controls.
- Do not automatically select a “best” generated image.
- Do not run AI agents automatically on each keystroke.
- Never silently overwrite the user's original prompt.
- Always expose the exact final prompt sent to the image model.
- Persistent or expensive AI actions require explicit user confirmation.
- Keep agent outputs reviewable, reversible, and cached.
- Preserve scroll position, layout, selection, filters, and active work.
- Prefer mock provider adapters before connecting paid APIs.
- Treat prompts, images, batches, references, presets, templates, styles, characters, cars/products, chats, recipes, projects, and variation profiles as first-class assets with consistent history, metadata, actions, and links.

## Development workflow

For each implementation phase:

1. Inspect the existing repository.
2. Read the relevant specification and diagrams.
3. Describe the intended vertical slice and affected files.
4. Implement one coherent, independently testable slice.
5. Add or update tests.
6. Run type checking, linting, tests, and the production build.
7. Review the diff.
8. Update `PLANS.md`.
9. Report completed work, unresolved issues, and deviations from the specification.

Do not claim completion unless the relevant checks pass.

## Product phases

1. Studio shell and responsive layout
2. Prompt composer and final-prompt transparency
3. Tags, styles, references, and preserve controls
4. Batch viewer and rich history
5. Asset library and focused asset editors
6. Search, filters, collections, and relationships
7. Chat, conversation history, and marker timeline
8. Radial menus and customizable shortcuts
9. On-demand agents and cached analysis
10. Performance modes and persistent storage
