# Prompt-Centered Studio Direction

## Decision

The studio adopts the interaction model from the supplied Krea-style references while retaining the Command Center's existing visual language. This is an interaction reference, not a visual clone.

## Visual system

- Canvas: near-black graphite.
- Surfaces: charcoal elevation steps with quiet borders.
- Text: soft white primary and cool-gray secondary text.
- Structural/status accent: teal.
- Selection and focus: electric blue.
- Primary generation action and strongest active highlight: acid lime only.

Use surface shifts and subtle borders for depth. Popovers sit one elevation above their trigger; modal overlays and side sheets sit above the canvas with a dimmed, lightly blurred backdrop. Do not use a Krea-like yellow brand treatment.

## Prompt control orbit

The prompt dock is the permanent creation surface. Its visible control row contains Model, Add images, the active preset size, Context, Elements, and Generate.

| Trigger | Layer | Purpose |
|---|---|---|
| Model | Anchored popover | Choose one verified hosted model and show health/availability. |
| Add images | Upload choice then asset-library modal | Upload or select saved references without leaving the current prompt. |
| Preset size | Anchored popover | Choose Square (1:1), Portrait (4:5), Story (9:16), or Landscape (16:9). |
| Context | Right-side sheet | Edit project intent, visual direction, and reference images. |
| Elements | Centered modal | Create, select, and edit reusable reference collections. |

Only one prompt setting layer may be open at once. Escape, outside click for non-modal layers, and explicit close controls return focus to the trigger. Motion is 150–250 ms and becomes opacity-only under reduced motion.

## Simple workflow mode

The default Studio does not show nodes. A separate workflow route may show a short horizontal semantic recipe: Prompt → References → Context/Style → Generate → Results. It uses automatic layout, teal connectors, no branching maze, and an ordered-list equivalent for keyboard and screen-reader users.

Never add sampler, scheduler, execution schedule, raw model, pixel-size, seed, or quality nodes.

## References

The local design explorations are named `design-prompt-overlay-1.png`, `design-prompt-overlay-2.png`, and `design-prompt-overlay-3.png`. They remain local working assets unless explicitly added to the repository as binary design media.
