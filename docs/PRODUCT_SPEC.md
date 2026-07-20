# AI Image Generation Command Center — Complete Product Specification

## 1. Product Summary

Build a **clean, dark-mode-first AI image generation command center** for people who want powerful prompting, references, reusable assets, history, and assisted workflows without low-level diffusion controls. The default experience is prompt-first; optional recipes may use a deliberately simple semantic node workflow.

The product should feel like a calm creative studio rather than a technical cockpit.

### Core promise

- Help users create, improve, vary, organize, trace, and reuse AI image work.
- Keep the final prompt and all transformations visible.
- Make AI actions explicit, optional, reviewable, reversible, and cached.
- Preserve user control over every important change.
- Make prompts, images, presets, chats, references, styles, and projects behave consistently as first-class assets.
- Avoid clutter through hidden menus, popovers, radial menus, hover previews, and progressive disclosure.

---

## 2. Product Principles

### 2.1 Studio first
The main Studio contains everything needed for active creation. Asset management opens in focused editors only when a user intentionally opens an asset.

### 2.2 Optional simple node workflows
The default Studio must remain understandable to a beginner and never require a node editor. A separate optional workflow surface may use only Prompt, References, Context/Style, Generate, and Results nodes. It must be automatically laid out, have a keyboard/screen-reader ordered-list equivalent, and never expose arbitrary nodes, sampler graphs, schedulers, execution schedules, or raw provider plumbing.

### 2.3 No sampler or scheduler controls
Do not expose samplers, schedulers, denoise internals, or similarly technical diffusion settings.

### 2.4 Visible final prompt
The exact final prompt sent to the image model must always be inspectable and copyable before generation.

### 2.5 Nothing runs invisibly
Agents never run on every keystroke or continuously in the background. AI actions run only after an explicit user action.

### 2.6 Analyze, then choose
Image analysis, prompt improvement, and agent suggestions must present findings first. The user chooses what to apply.

### 2.7 Reversible by default
Important actions support undo, restore, comparison, or version rollback.

### 2.8 No dead ends
Every asset links naturally to its source, uses, related chat, project, history, and descendants.

### 2.9 Preserve context
Opening previews, editors, relationships, or comparisons must not lose the current scroll position, selection, layout, or active work.

### 2.10 First-class assets
Prompts, images, batches, references, presets, styles, templates, characters, cars/products, chats, recipes, projects, work sessions, and variation profiles use consistent actions, metadata, history, filtering, and inspection patterns.

---

# 3. Information Architecture

## 3.1 Main areas

### Studio
The primary creation workspace containing the prompt box, modifier tags, active references, style controls, generation actions, current output, and context-aware chat access.

### History
A searchable, filterable record of prompts, improvements, variations, uploaded images, generated batches, chats, presets, and asset changes.

### Asset Library
A unified library for characters, cars/products, styles, scenes, backgrounds, templates, references, prompt blocks, recipes, and uploaded images.

### Projects
Groups prompts, chats, assets, batches, references, settings, notes, snapshots, and work sessions around a creative goal.

### Chat
A floating, pinnable assistant with text chat, live voice, linked assets, conversation history, and a marker-based conversation timeline.

### Settings
A resizable modal dialog with live-applied settings, preview, search, categories, favorite settings, and cancel-to-revert behavior.

---

# 4. Studio Workspace

## 4.1 Resizable workspace panels
History, files, text tools, prompt sections, chat, and preview panels can be resized with drag handles.

- Sizes are remembered per project.
- Include Reset layout.
- Include named layout presets such as Prompting, Review, Compare, and Focus.
- Panels scale correctly across monitors, browser zoom levels, and window sizes.

## 4.2 Dark mode
Dark mode is the default design direction.

- Use high-contrast text.
- Keep surfaces dark but visually separated.
- Avoid muddy low-contrast gray-on-gray styling.
- Apply the theme consistently to popovers, radial menus, dialogs, hover cards, timelines, and viewers.

## 4.3 Focus mode
Hide everything except the current prompt, active references, and current image or batch.

- One action restores the previous layout.
- Focus mode must not alter saved panel sizes.

## 4.4 Workspace snapshots
Save the exact state of the Studio.

A snapshot includes:

- panel sizes and visibility
- active prompt
- selected tags
- locked tags
- references and reference intent
- active variation profiles
- style selections
- named preset size, output count, and batch state
- currently selected image or batch
- chat pin state

Snapshots can be named, restored, duplicated, or deleted.

## 4.5 Work sessions
Group everything created or changed during one creative session.

A work session records:

- start and end time
- project
- prompts changed
- images generated
- assets used or edited
- chats involved
- notes
- layout snapshot

Users can resume a session exactly where they left off.

## 4.6 Workspace notes
Allow simple project-level sticky notes that are not part of the prompt.

Examples:

- Use this for Instagram.
- Keep the car grille unchanged.
- Try a brighter version tomorrow.

---

# 5. Prompt Composer

## 5.1 Resizable auto-growing prompt box
The prompt box expands automatically as text grows.

- It remains manually resizable.
- It grows until a configurable maximum height, then scrolls internally.
- Sending or generating must not clear the prompt by default.
- Include a separate Clear button.
- Include an optional Clear after send setting.

## 5.2 Prompt dock and compact controls
The prompt box is the primary Studio anchor. It contains a compact attached control row for Model, Add images, preset size, Context, Elements, and Generate. Controls remain visually and spatially attached to the prompt rather than being scattered across a permanent inspector.

Short choices use anchored popovers. Asset browsing and element collections open as modal overlays; longer project instructions open as a right-side context sheet. Only one prompt setting layer may be open at a time.

## 5.3 Preset size selection
The only selectable sizes are **Square (1:1)**, **Portrait (4:5)**, **Story (9:16)**, and **Landscape (16:9)**. Landscape is the default. The user selects a named preset with an aspect-ratio silhouette; never show or accept raw pixel dimensions or quality tiers. Provider adapters privately map the preset to a supported request and record resolved output dimensions in provenance.

## 5.4 Prompt layers and dismissal
Model choice is a small anchored single-select popover. Add images opens an upload choice then a searchable asset-library modal. Context opens a right-side sheet. Elements opens a collection modal. Non-destructive layers close with Escape, outside click, or a close control and restore focus to their trigger. Trap focus only in modal dialogs and sheets.

## 5.5 Final prompt preview
Always show the exact final prompt that will be sent to the model.

The preview supports:

- Copy final prompt
- Expand or collapse
- Compare against the original
- Show which tags, presets, profiles, and references contributed
- Show locked elements
- Show any AI rewrite as a visible version rather than silently replacing the original

## 5.6 Generate Image
This action generates images only.

It must not automatically create a new prompt, improve the prompt, analyze the prompt, or clear the prompt.

## 5.7 Improve Prompt
A secondary action next to Generate Image.

Behavior:

1. Preserve the original prompt.
2. Generate an improved version only after the user clicks.
3. Show original and improved versions side by side.
4. Highlight the differences.
5. Explain the changes briefly.
6. Offer Accept, Reject, Copy, Save as preset, and Continue editing.
7. Save both versions to history even if no image is generated.
8. Tag the new version as Improved and link it to the original.

## 5.8 Generate Prompt
A separate action that generates text prompts only.

It must not generate images.

Before generating, open a small preserve-control popover where the user chooses what to keep, change, or treat flexibly.

Possible fields:

- subject
- character identity
- car/product identity
- style
- composition
- camera
- lighting
- color palette
- references
- background
- locked tags
- custom details

## 5.9 Three-state preserve controls
Each preserve item supports three states:

- **Preserve** — do not change.
- **Flexible** — may change slightly.
- **Regenerate** — intentionally change.

Preferred interaction:

- left click: Regenerate
- right click: Preserve
- middle click or cycle control: Flexible

The active state must be visually obvious through icons and consistent colors.

Also include:

- Preserve all
- Set all flexible
- Regenerate all

## 5.10 Prompt diff
Show a clear comparison between any two prompt versions.

Highlight:

- added text
- removed text
- changed text
- changed tags
- changed references
- changed profiles
- changed preserve rules

## 5.11 Prompt timeline
Show a lineage chain such as:

`Original → Improved → Variation → Final`

Each node is clickable and restores or compares that version.

## 5.12 Prompt playground
A safe comparison area for testing multiple prompt versions before generating images.

Users can:

- duplicate a prompt into several branches
- modify each branch independently
- compare text side by side
- merge selected changes
- promote one version to the main prompt

## 5.13 Scratchpad
A sandbox for unfinished ideas that does not affect the main prompt.

Users can place:

- fragments
- alternate descriptions
- references
- modifier tags
- notes
- copied prompt sections

Any scratchpad item can later be inserted into the main prompt or saved as an asset.

## 5.14 Reusable prompt blocks
Allow reusable sections such as:

- subject
- environment
- composition
- camera
- lighting
- materials
- mood
- restrictions
- negative instructions

Blocks can be inserted, locked, reordered, duplicated, saved, or swapped without rewriting the whole prompt.

---

# 6. Modifier Tags and Prompt Logic

## 6.1 Modifier tag panel
Place modifier tags on the left side below or beside the prompt area in collapsible sections.

Suggested sections:

- subject
- character
- car/product
- camera
- lens
- composition
- lighting
- color
- materials
- environment
- background
- mood
- realism
- abstraction
- effects
- negative modifiers

## 6.2 Clickable tags
Clicking a tag adds it as a visible chip.

Tags remain editable and removable.

## 6.3 Merge Tags with Prompt
Provide an explicit button that combines the original prompt and selected tags into a clean final prompt.

Flow:

1. Click Merge Tags.
2. Show a generated preview.
3. Offer Copy final prompt.
4. Offer Replace original.
5. Offer Save as prompt version.
6. Do not change the original unless accepted.

## 6.4 Locked tags
Users can lock specific tags.

Locked tags:

- cannot be removed by agents
- cannot be overridden by variation profiles
- are carried into cloned runs
- are shown clearly in history
- remain visible in the final prompt preview

## 6.5 Rule-based prompt logic
Use deterministic local rules for simple conflicts.

Examples:

- incompatible style combinations
- mutually exclusive camera rules
- contradictory subject states
- duplicated modifiers
- a preset that forbids a selected tag

This is not an AI feature.

When enabled:

- conflicting tags turn red or show a warning
- no automatic correction occurs
- the user can ignore, continue, or ask AI to balance
- the system must still allow deliberately strange or conflicting combinations

The prompt logic toggle is off by default unless the user enables it.

## 6.6 Creative conflict mode
A user can intentionally allow unusual or conflicting combinations.

This mode:

- keeps warnings visible
- does not block generation
- does not auto-normalize the prompt
- is useful for surreal, hybrid, or experimental images

---

# 7. Styles and Identity Preservation

## 7.1 Style library
Provide a large style library that supports multi-select.

Top-level styles prominently include:

- Realistic
- Abstract

Anime can be included.

Do not make watercolor, black-and-white, generic pencil drawing, or generic hand-drawn styles primary defaults. They may exist only as optional user-added or secondary styles.

## 7.2 Multiple active styles
Users can activate more than one style simultaneously.

This allows:

- deliberate hybrid styles
- unusual image combinations
- experimental outputs

Conflicting combinations may show rule-based warnings but remain allowed.

## 7.3 Preserve Identity
Add toggles for preserving recognizable identity of:

- character
- car/product
- background
- other selected subjects

When enabled, the selected subject remains highly recognizable and mostly realistic even when effects are applied.

It should not become an unrelated cartoon, hand-drawn object, or heavily distorted replacement unless the user explicitly allows that.

## 7.4 Per-subject style assignment
When a Preserve Identity toggle is active, show an optional style selector for that subject.

Example:

- Character: photorealistic
- Car: realistic metallic product photography
- Background: abstract neon geometry

This allows style changes around the subject without destroying identity.

---

# 8. Variation System

## 8.1 Dedicated variation panel
Variations use their own panel rather than sharing the Generate Prompt flow.

A variation stays related to the source prompt, while Generate Prompt may create a new direction.

## 8.2 Variation presets
Include example presets such as:

- cinematic
- minimal
- different camera
- different lighting
- new environment
- stronger realism
- more abstract
- only core idea
- safe iteration
- creative exploration

## 8.3 Custom variation profiles
Users can create reusable variation profiles.

Each profile contains:

- name
- color
- icon
- custom instructions
- tags
- preserve rules
- flexible rules
- regenerate rules
- reference behavior
- optional style selection
- version history

Profiles can be:

- created
- edited
- duplicated
- reordered
- exported
- imported
- archived
- favorited

## 8.4 Multiple active variation profiles
Several profiles can be activated at once.

The interface shows active profiles as compact colored chips or cards.

## 8.5 Profile priority
Users can drag active profiles to set execution priority.

## 8.6 Profile conflict warnings
If active profiles conflict, show a warning without automatically changing them.

Offer:

- continue
- disable one
- reorder
- ask AI to reconcile
- save the current combination as a group

## 8.7 Agent groups
Save frequently used sets of variation profiles as named groups.

Example:

`Automotive Launch = Product realism + Dramatic lighting + Preserve car identity`

## 8.8 Versioning
Every variation profile has version history and rollback.

---

# 9. References and Uploaded Images

## 9.1 Upload images
Users can upload images directly into:

- the current prompt
- the reference library
- a character preset
- a car/product preset
- a template
- a project
- the scratchpad

Every upload becomes a saved asset and appears in history.

## 9.2 Reference intent
Every reference states how it should be used.

Use a dropdown labeled **Use this reference as**.

Options:

- style
- character identity
- car/product identity
- pose
- composition
- camera angle
- lighting
- color palette
- background
- texture
- material
- selected detail
- general inspiration

This prevents the model from copying the wrong parts of an image.

## 9.3 Area selection
Allow the user to crop, mask, or highlight a region of a reference image.

The selected region can be used as:

- a detail
- a material
- a logo shape
- a garment detail
- a facial feature
- a car component
- a background element

## 9.4 Image analysis
Image analysis runs only after the user clicks Analyze Image.

It can identify:

- subjects
- characters
- cars/products
- composition
- camera angle
- style
- lighting
- colors
- materials
- background
- text
- possible prompt tags
- reusable details

## 9.5 Analyze, then choose
After analysis, show findings grouped into selectable categories.

The user chooses what to keep.

Example toggles:

- keep car identity
- keep camera angle
- keep lighting
- keep color palette
- change background
- use only selected detail

Nothing is applied automatically.

## 9.6 Reference thumbnails
Show references as compact chips or small thumbnails near the prompt.

Clicking opens:

- full preview
- reference intent
- selected area
- analysis results
- usage history
- reuse action
- remove action

## 9.7 Reference comparison
Compare two references side by side with their tags, intent, analysis, and usage.

## 9.8 Reference evolution
Show how a reference was reused or transformed over time across projects.

Each step links to the related prompt, image, batch, chat, or preset.

## 9.9 Clone this run
Load all reusable generation settings from a historical run:

- prompt
- final prompt
- tags
- locked tags
- references
- reference intent
- named preset size
- batch size
- style selections
- variation profiles
- preserve rules

The prompt box remains intact unless the user confirms replacement.

---

# 10. Presets, Templates, and Asset Editors

## 10.1 Preset library
Organize presets into sections such as:

- Characters
- Cars and products
- Styles
- Scenes
- Backgrounds
- Lighting
- Camera setups
- Prompt blocks
- Variation profiles
- Recipes
- Templates

Each preset card includes:

- thumbnail
- name
- tags
- style metadata
- created date and time
- modified date and time
- usage count
- favorite state

## 10.2 Save from anywhere
Allow saving a preset from:

- prompt
- final prompt
- history
- image
- batch
- chat
- reference analysis
- variation profile

## 10.3 Dedicated asset editor
The Studio remains one main page, but opening a saved asset launches a focused editor.

The editor can be:

- a full-screen overlay
- a focused page with breadcrumbs
- a large modal panel

It should not load the whole Studio unnecessarily.

From the editor, users can jump back to:

- Studio with the asset preloaded
- related chat
- project
- history
- relationship view

## 10.4 Hover preview and click-to-open
After a one- or two-second hover over a preset, template, style, character, car, or history item, show a compact preview card.

The hover card shows:

- image or icon
- name
- short description
- created and modified times
- key tags
- usage count
- quick info button

Clicking opens the full editor or full details.

The preview can be pinned.

## 10.5 Preset dependency system
When a preset changes, show where it is used.

Example:

`Character “Ava” is used in 6 projects, 12 prompts, and 3 recipes.`

Before applying updates, offer:

- update everywhere
- update selected uses
- update only this project
- create a new version
- keep existing uses unchanged

No dependent asset changes automatically.

## 10.6 Prompt and asset aliases
Allow one asset to have alternate names without duplicating it.

## 10.7 Recipe builder
Save an entire generation workflow rather than only a prompt.

A recipe may include:

- prompt blocks
- tags
- locked tags
- references
- reference intent
- style selections
- variation profiles
- preserve rules
- named preset size
- batch size
- post-generation actions

Recipes can be rerun in one action.

Recipes may optionally be visualized as a small directed flow of approved semantic nodes: Prompt, References, Context/Style, Generate, and Results. The data model remains serializable and acyclic; low-level generation nodes are out of scope.

## 10.8 Reusable selection sets
Save common selections such as:

- Preserve car, camera, and color palette
- Keep character identity and lighting
- Regenerate background and composition

Selection sets can be applied to prompt generation, variation, or image analysis results.

## 10.9 Project templates
Start a project with saved defaults.

Examples:

- Automotive
- Character portrait
- Product launch
- Social campaign
- Experimental abstract

A template may preload layouts, styles, agents, presets, filters, and references.

---

# 11. Image Generation and Batch Workflow

## 11.1 Batch generation
Output count is selected from the prompt dock only when the chosen provider and quota policy allow it. The prompt dock keeps the current named preset size visible.

## 11.2 Batch as a first-class asset
A batch remains grouped permanently.

It has:

- name
- prompt
- final prompt
- images
- references
- settings
- tags
- project
- chat links
- created time
- generation duration
- history
- lineage

## 11.3 Batch preview
Clicking a history thumbnail opens the entire batch.

Show:

- large active image
- short prompt preview
- full prompt access
- all image thumbnails
- references used
- generation settings
- source prompt lineage
- action toolbar

## 11.4 Large image toolbar
The visible toolbar above the enlarged image includes:

- Download image
- Download whole batch
- Variate
- Add as reference
- Add to prompt
- Copy prompt
- Save as preset
- Save as style
- Favorite
- Compare
- Open history
- Jump to chat

## 11.5 Thumbnail quick actions
Each thumbnail supports:

- Download
- Variate
- Favorite
- Reject
- Mark final
- Open radial menu

These actions can remain hidden until the user invokes the context menu or radial menu.

## 11.6 Single thumbnail rail
Use one horizontal rail.

Order:

1. current batch thumbnails
2. thin separator
3. small representative tiles for other batches

Clicking another batch tile changes the active batch while keeping the viewer open.

## 11.7 Loop navigation
Within a batch:

- Left and right arrow keys navigate images.
- Navigation loops from last to first and first to last.
- Mobile supports swipe.
- Mouse supports invisible left and right click zones.

## 11.8 Invisible click navigation
Do not show arrow buttons or shading.

Behavior:

- clicking the left side moves to the previous image
- clicking the right side moves to the next image
- the cursor may change to a left or right arrow
- no other visible hint appears

## 11.9 Close enlarged mode
A narrow outer gutter around the large viewer closes enlarged mode when clicked.

The gutter must be large enough to use deliberately but small enough to avoid frequent accidental closing.

## 11.10 Manual compare mode
Select two to four images and compare them side by side.

Support:

- synchronized zoom
- pan
- prompt comparison
- reference comparison
- favorite/reject/final states
- image metadata
- visual difference slider when comparing two images

Do not include automatic AI best-image selection.

## 11.11 Visual image diff
Use a split slider or overlay to compare two related images.

This is useful for:

- original versus variation
- before versus fix
- reference versus output
- style change
- identity preservation check

---

# 12. History, Lineage, and Metadata

## 12.1 Rich history cards
Each history entry is a collapsible card.

Collapsed state includes:

- thumbnail
- generated name
- first line of prompt
- date and time
- style
- tags
- badges such as Draft, Improved, Variation, Used as reference, Uploaded, Generated
- three-dot menu
- expand chevron

## 12.2 Prompt history without generation
Prompts are saved even when no image is generated.

Possible states:

- Draft
- Improved
- Variation
- Generated
- Abandoned
- Promoted to preset

## 12.3 Expanded history details
Expanded cards show:

- full prompt
- final prompt
- source prompt
- prompt diff
- reference images
- reference intent
- selected variation profiles
- generation settings
- tags and locked tags
- related chat
- created and modified times
- duration
- lineage
- item timeline

## 12.4 History actions
Support:

- Copy prompt
- Clone run
- Save as preset
- Save as style
- Add as reference
- Download
- Batch download
- Variate
- Compare
- Favorite
- Add to collection
- Jump to chat
- Open full details

## 12.5 Generated names and tags
An on-demand lightweight agent may generate:

- a short name
- description
- tags
- category
- style labels

These are editable and cached.

They must not regenerate automatically.

## 12.6 Per-item timeline
Every prompt, image, batch, preset, template, character, car, style, chat, recipe, and project can show a collapsible timeline.

Example:

- Created at 22:14
- Prompt improved at 22:16
- Variation profile applied at 22:20
- Used as reference at 22:28
- Added to project at 22:31
- Preset updated at 22:45

Clicking an event can:

- jump to the related state
- compare with the current state
- open the related chat
- restore that version

## 12.7 Decision history
Track why a change happened, not only what changed.

Possible sources:

- manual edit
- Improve Prompt
- variation profile
- chat instruction
- reference analysis
- preset update
- cloned run

Users can add their own note explaining a decision.

## 12.8 Lineage
Show how assets descend from one another.

Example:

`Uploaded reference → Prompt → Improved prompt → Batch → Selected image → Variation → Preset`

## 12.9 Full metadata
Store and display:

- name
- type
- style
- tags
- created date
- created time
- modified date
- modified time
- duration
- project
- source
- parent
- descendants
- related chat
- generation provider
- settings
- references
- version

---

# 13. Chat and Live Voice

## 13.1 Floating chat button
Use a small floating button that stays unobtrusive.

Clicking opens the chat window.

## 13.2 Pinnable chat window
The chat window supports:

- text chat
- Start Live Voice
- Stop Live Voice
- pin toggle
- minimize
- resize
- conversation selector

When pinned, clicking outside does not close it.

## 13.3 Live voice
Live voice behaves like a normal conversation while the user works.

Requirements:

- explicit start and stop
- no always-on listening
- current Studio context
- interruption support
- confirmations before expensive or persistent actions
- visible transcript
- ability to jump from transcript entries to affected assets

## 13.4 Context awareness
The assistant can read the current:

- prompt
- final prompt
- tags
- locked tags
- references
- reference intent
- style selection
- active variation profiles
- selected images
- batch
- project
- visible history item

## 13.5 Context card
Inside chat, show a compact card with:

- active variation profiles
- preserve rules
- locked tags
- selected references
- batch settings

Each item is clickable and opens the relevant control.

## 13.6 Chat history
Each conversation is saved with:

- generated title
- date and time
- linked project
- linked prompts
- linked images and batches
- linked presets
- linked references
- agent actions
- duration

Chat history is searchable and filterable.

## 13.7 Jump between chat and assets
If an image or prompt was created or changed in chat, show Jump to conversation.

This opens the exact chat and scrolls to the relevant message.

Inside chat, linked asset cards jump back to the exact prompt, image, batch, preset, or history item.

## 13.8 Conversation marker timeline
Use a thin vertical timeline beside long chats.

Markers use consistent colors and simple line ticks for:

- ordinary chat messages
- prompts
- improved prompts
- variations
- generated images
- references
- presets
- agent actions
- decisions

Clicking a marker jumps to that point.

## 13.9 Timeline marker filters
Allow filtering the chat timeline to show only selected marker types.

Examples:

- prompts only
- variations only
- generated images only
- references only
- presets only
- agent actions only

Filters support multi-select.

---

# 14. Agents and Token Efficiency

## 14.1 On-demand agent rule
Agents never run passively.

They run only after an explicit action such as:

- Improve Prompt
- Generate Prompt
- Analyze Image
- Suggest Tags
- Review Image
- Apply Variation Profile
- Check Consistency
- Update Preset

## 14.2 Caching
Cache agent outputs.

Do not re-run the same analysis unless:

- the input changed
- the user requests refresh
- the user chooses a different model or depth

## 14.3 Lightweight versus deep analysis
Use lightweight models or deterministic logic for:

- names
- tags
- categories
- duplicate detection
- simple conflicts
- metadata

Deep analysis is manual and useful for:

- large batches
- repeated generation failures
- character consistency
- car/product consistency
- complex reference interpretation
- final export review
- detailed image diagnosis

## 14.4 Prompt architect
Improves prompt clarity, structure, and completeness while preserving the original.

## 14.5 Preflight checker
Reviews a prompt before generation and identifies missing or conflicting information.

It suggests; it does not automatically rewrite.

## 14.6 Variation agents
Apply saved variation profiles and custom instructions.

## 14.7 Consistency agent
Checks consistency across related prompts, references, characters, cars/products, and batches.

It may identify drift but must not silently alter assets.

## 14.8 Image review and fix suggestions
Analyzes generated images for prompt mismatch, identity drift, composition problems, or unwanted details.

It suggests prompt fixes or variation steps.

It does not automatically choose the best image.

## 14.9 Agent confirmation
Before an agent:

- spends significant credits
- modifies a saved asset
- updates dependent presets
- changes multiple items
- runs a large batch

show a confirmation with estimated scope.

## 14.10 Agent diff
When an agent changes an asset, show exactly what will change.

Offer:

- Accept
- Reject
- Edit
- Apply to selected
- Save as new version

## 14.11 Agent activity log
Record:

- which agent ran
- when
- input asset
- action
- model or provider
- token or cost estimate
- output
- accepted or rejected state
- resulting assets

---

# 15. Search, Filters, Collections, and Relationships

## 15.1 Global search
Search across:

- prompts
- final prompts
- images
- batches
- chats
- presets
- templates
- characters
- cars/products
- styles
- references
- recipes
- projects
- notes
- tags

Support exact text and semantic meaning.

## 15.2 Universal filters
Every list or library uses the same filtering pattern.

Relevant filters may include:

- asset type
- style
- tag
- character
- car/product
- reference
- project
- date
- time
- favorite
- status
- source
- agent
- variation profile

## 15.3 Multi-select filters
Users can select several values at once.

## 15.4 Match Any or Match All
For multi-select filters:

- Match Any returns items matching at least one selected value.
- Match All returns only items matching every selected value.

## 15.5 Active filter chips
Show active filters as removable chips.

## 15.6 Saved filters and saved searches
Save common queries as named views.

Examples:

- Recent automotive projects
- Favorite character presets
- Abstract images from this month
- Batches using a specific reference

## 15.7 Collections
Collections can contain mixed asset types.

Example:

A campaign collection may contain prompts, images, chats, references, presets, and notes.

## 15.8 Smart collections
Automatically update based on rules.

Example:

`All favorite images tagged automotive created this month.`

## 15.9 Favorites with notes
A favorite can include a note explaining why it matters.

## 15.10 Relationship explorer
Show how assets connect.

Users can step through:

- source
- parent
- children
- project
- chat
- references
- presets
- batches
- variations
- uses

## 15.11 Asset health indicators
Use simple rule-based indicators for:

- missing reference
- broken asset link
- outdated preset version
- unused preset
- duplicate tag
- unresolved dependency

No AI is required.

---

# 16. Navigation, Action Menus, Shortcuts, and Radial Menus

## 16.1 Universal action menu
Every asset offers a consistent action menu.

Typical actions:

- Open
- Edit
- Duplicate
- Favorite
- Add to collection
- Show history
- Show relationships
- Jump to chat
- Export
- Delete or archive

## 16.2 Command palette
Provide a searchable action palette for users who prefer it.

It is fully rebindable and does not require a two-hand shortcut.

## 16.3 Context-sensitive radial menus
Use two major radial menu contexts.

### Image radial
Possible slices:

- Variate
- Download
- Add as reference
- Save preset
- Compare
- Favorite
- View prompt
- Open history

### Prompt radial
Possible slices:

- Generate image
- Improve prompt
- Generate prompt
- Merge tags
- Variations
- Open tags
- References
- Save preset

Limit each radial to approximately six to eight slices.

## 16.4 One-hand operation
The user can bind radial menus and actions to:

- right click
- middle click
- mouse side buttons
- keyboard keys
- other supported mouse buttons

Do not require two-hand combinations.

## 16.5 Native binding capture
When editing a shortcut, the app enters a temporary capture mode.

If the user presses a mouse button or key, that exact input becomes the binding.

During capture:

- other app shortcuts are suspended
- operating-system shortcuts remain unaffected
- capture exits after a configurable timeout
- timeout choices may include 3 seconds, 5 seconds, 10 seconds, or never
- Esc cancels capture

## 16.6 Modal shortcut suspension
When a radial menu, rebind dialog, modal, or similar interaction is active, conflicting app shortcuts are temporarily suspended.

## 16.7 Radial visual design
Use:

- lightweight vector icons
- consistent icon style
- optional short labels
- subtle translucency
- strong contrast
- a large center dead zone
- color-coded slices
- smooth but fast animation

## 16.8 Responsive radial size
The radial menu:

- always opens under the cursor
- scales with monitor resolution
- scales with browser zoom
- supports manual Small, Medium, Large, and custom size
- updates live in settings

## 16.9 Radial gesture behavior
The user can:

- hold a bound input
- move toward a slice
- release to activate
- release in the center to cancel
- press Esc to cancel
- move beyond a configurable outer radius to cancel

Gesture distance and cancel radius are configurable.

## 16.10 Radial editor
Allow dragging actions around the radial menu.

Users can:

- reorder slices
- change icons
- change colors
- hide actions
- create layouts for Image Review, Prompt Editing, and General Navigation
- save and switch radial layouts

---

# 17. Settings and Personalization

## 17.1 Settings modal
Settings opens as a popup or modal, not a separate page.

The modal is:

- resizable
- searchable
- categorized
- pinnable
- keyboard accessible

## 17.2 Live settings
Changes apply immediately where safe.

Include Cancel to revert all changes made during the current settings session.

## 17.3 Favorite settings
Users can pin frequently changed settings to a Favorites section.

## 17.4 Color system
Use consistent action colors throughout:

- radial slices
- history markers
- profile chips
- buttons
- statuses
- timeline events

Users can customize colors, and changes update across the app.

## 17.5 Icon system
Use lightweight SVG icons from a consistent library.

Allow custom icon selection for radial actions, profiles, and selected assets.

## 17.6 Tooltip behavior
Important controls can show tooltips after a configurable one- or two-second hover delay.

Tooltips explain behavior, not only repeat the label.

---

# 18. Performance, Memory, and Connectivity

## 18.1 Performance budget
The app remains responsive with large histories, many projects, and large asset libraries.

## 18.2 Lazy loading
Load heavy content only when needed.

Examples:

- full-resolution images
- long chat transcripts
- old history
- relationship graphs
- deep metadata

## 18.3 Virtualized lists
Use virtual lists for history, chats, asset grids, presets, and batches.

## 18.4 Thumbnail caching
Cache optimized thumbnails separately from full-resolution assets.

## 18.5 Background prefetch
Prefetch only likely next items, such as the next image in a batch.

Prefetch level is configurable.

## 18.6 Debounced input
Do not trigger expensive search, parsing, autosave, or layout work on every keystroke.

## 18.7 Compression
Compress previews, thumbnails, and cached metadata while retaining original assets where needed.

## 18.8 Low Memory Mode
Reduce memory usage by:

- limiting decoded full-resolution images
- unloading inactive viewers
- shrinking cache
- disabling aggressive prefetch
- simplifying animations

## 18.9 Bandwidth Saver
Reduce network use by:

- loading thumbnails first
- delaying full-resolution downloads
- disabling unnecessary prefetch
- lowering preview quality
- limiting simultaneous downloads

## 18.10 Adaptive connection mode
Detect slow or unstable connections.

Prompt:

`Connection appears slow. Switch to Bandwidth Saver?`

Options:

- Enable now
- Always enable on slow connections
- Never ask again

Bandwidth Saver and Low Memory Mode remain separate.

## 18.11 Performance monitor
Offer a small hideable monitor showing:

- active downloads
- cache size
- memory estimate
- queued jobs
- current bandwidth mode
- agent activity
- generation status

---

# 19. Undo, Restore, and Safety

## 19.1 Global undo history
Allow undo across prompt edits, asset changes, layout changes, tag changes, and supported agent actions.

## 19.2 Version restore
Restore previous versions of prompts, presets, templates, variation profiles, and recipes.

## 19.3 Dependency preview
Before changing an asset used elsewhere, show every affected item.

## 19.4 Confirm destructive actions
Confirm:

- deleting assets
- overwriting prompts
- updating all dependencies
- clearing history
- replacing the active prompt
- large token or credit actions

## 19.5 Review queue
Allow users to mark assets for later review.

The review queue can include prompts, images, batches, presets, references, and chats.

---

# 20. Additional Productivity Features

## 20.1 Workflow macros
Save a sequence of actions and replay it.

Example:

1. Analyze selected reference
2. Keep car identity and lighting
3. Apply Automotive Launch profile
4. Generate four images
5. Save the batch to Campaign collection

Macros require confirmation before costly steps.

## 20.2 Branching
Create a branch for wild experimentation without copying an entire project manually.

Branches preserve a common source but develop independently.

## 20.3 Pinned context
Pin selected references, presets, notes, or goals while navigating other assets.

## 20.4 Project goal memory
Each project stores a short editable goal.

Agents use it only when explicitly invoked.

## 20.5 Review mode
A clean, mostly read-only mode for reviewing images, prompts, and decisions without accidental edits.

## 20.6 Universal inspector
Every first-class asset opens the same inspector structure:

- Overview
- Content
- Metadata
- History
- Relationships
- Uses
- Versions
- Notes

## 20.7 Progressive disclosure
Beginners see a simple interface.

Advanced controls remain one click away and can be pinned if desired.

---

# 21. Explicit Non-Goals

Do not build or expose:

- technical or arbitrary node graphs; the approved simple semantic workflow is the sole exception
- sampler controls
- scheduler controls
- execution schedules
- raw pixel-size inputs
- quality selectors
- automatic AI calls on every keystroke
- automatic AI selection of the best image
- always-on microphone listening
- hidden final prompts
- silent prompt replacement
- automatic dependency updates
- a separate full settings page
- visible image navigation arrows
- mandatory two-hand keyboard shortcuts
- forced style conflict correction

---

# 22. Diagram Guidance

The separate `docs/DIAGRAMS.md` file includes:

- high-level product architecture
- main creation workflow with swimlanes
- reference intent decision tree
- asset relationship model
- history and lineage state flow
- radial menu interaction state machine
- agent and token-control flow

Use those diagrams as implementation inputs. Do not treat them as decorative documentation.

---

# 23. Suggested Build Order

## Phase 1 — Prompt-centered Studio shell

- dark responsive layout
- resizable panels
- layout persistence and reset
- auto-growing prompt box
- prompt dock with anchored model and preset-size popovers
- asset-library modal, context sheet, and element-collections modal
- final prompt preview
- style and tag panels
- reference chips
- real hosted-generation stage and result viewer
- history cards
- settings modal
- floating pinnable chat shell

## Phase 2 — Assets and history

- first-class asset model
- projects
- presets
- references
- full metadata
- timelines
- lineage
- filters
- collections
- hover previews
- focused asset editors

## Phase 3 — Prompt workflows

- Improve Prompt
- Generate Prompt
- preserve controls
- variation profiles
- rule-based prompt logic
- locked tags
- prompt diff
- prompt playground
- recipes

## Phase 4 — Chat and agents

- floating chat
- chat history
- live voice controls
- context card
- marker timeline
- on-demand agents
- caching
- agent log
- confirmations

## Phase 5 — Power interaction

- radial menus
- shortcut binding
- mouse support
- command palette
- compare mode
- workflow macros
- adaptive performance modes

---

# 24. Acceptance Criteria

The product is successful when:

1. A beginner can create an image without seeing a node workflow, samplers, schedulers, pixel dimensions, quality tiers, or technical diffusion settings.
2. The exact final prompt is always visible before generation.
3. No AI action happens without an explicit user action.
4. Prompt improvement never destroys the original.
5. Every generated or uploaded image is traceable to prompts, references, chats, and settings.
6. History saves prompts even when no image is generated.
7. A user can clone a historical run with all settings and references.
8. References clearly state what they are used for.
9. Batches remain grouped and can be reviewed with looping keyboard and mouse navigation.
10. The user can compare images manually without AI selecting a winner.
11. Variation profiles can be combined, reordered, versioned, and saved in groups.
12. Tags can be merged, locked, and conflict-checked without forced correction.
13. Chat can jump to assets and assets can jump to the exact chat moment.
14. Every major asset has consistent actions, metadata, history, relationships, and filtering.
15. Settings apply live and can be cancelled.
16. The app remains usable on slow connections and low-memory devices.
17. One-hand mouse workflows and radial menus are fully rebindable.
18. All important changes can be undone, restored, or reviewed before applying.
19. Model, references, preset size, context, and elements are opened from the prompt dock as anchored popovers or focused overlays; no permanent inspector is required for active generation.
20. Size selection offers only Square (1:1), Portrait (4:5), Story (9:16), and Landscape (16:9); actual output dimensions are recorded after generation rather than exposed as a choice.
21. Optional workflows use only the approved simple semantic nodes and always have a linear accessible equivalent.

---

# 25. Core Product Questions

Every important object and view should make it easy to answer:

- What is this?
- Where did it come from?
- Where is it used?
- What changed?
- Why did it change?
- How can I reuse it?

Every view should answer one primary question well:

- Studio: What am I building now?
- History: What happened?
- Asset editor: What is this item and how is it used?
- Chat: What did I ask and what changed?
- Relationship view: Where did this come from and where did it go?
- Settings: How should the app behave?
