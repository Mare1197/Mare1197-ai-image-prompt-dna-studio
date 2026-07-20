# AI Image Generation Command Center

## Authoritative project documents

Before planning or implementing significant work, read:

1. `docs/PRODUCT_SPEC.md` — authoritative requirements and acceptance criteria.
2. `docs/DIAGRAMS.md` — architecture, workflows, states, and relationships.
3. `docs/DESIGN_DIRECTION.md` — prompt-dock layout, color system, and overlay behavior.
4. `prompts/INITIAL_BUILD_PROMPT.txt` — initial implementation direction.

If instructions conflict, use this priority:

1. The user's latest instruction
2. `docs/PRODUCT_SPEC.md`
3. `docs/DIAGRAMS.md`
4. `docs/DESIGN_DIRECTION.md`
5. `prompts/INITIAL_BUILD_PROMPT.txt`

## Non-negotiable product rules

- Allow optional simple node workflows only: Prompt, References, Context/Style, Generate, and Results. Keep them separate from the default Studio, automatically laid out, and paired with an accessible ordered-list editor.
- Do not expose sampler, scheduler, execution-schedule, raw model parameter, pixel-size, or quality controls. Users choose named presets only: Square (1:1), Portrait (4:5), Story (9:16), or Landscape (16:9).
- Do not automatically select a “best” generated image.
- Do not run AI agents automatically on each keystroke.
- Never silently overwrite the user's original prompt.
- Always expose the exact final prompt sent to the image model.
- Persistent or expensive AI actions require explicit user confirmation.
- Keep agent outputs reviewable, reversible, and cached.
- Preserve scroll position, layout, selection, filters, and active work.
- Production generation uses runtime-verified hosted providers behind adapters. MSW and recorded fixtures may mock network responses only in tests; production UI never offers mock generation.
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

1. Prompt-centered Studio shell, overlays, and responsive layout
2. Prompt composer, final-prompt transparency, and hosted-provider preparation
3. Simple workflow recipes, tags, styles, references, and preserve controls
4. Batch viewer and rich history
5. Asset library and focused asset editors
6. Search, filters, collections, and relationships
7. Chat, conversation history, and marker timeline
8. Radial menus and customizable shortcuts
9. On-demand agents and cached analysis
10. Performance modes and persistent storage
