# AI Image Generation Command Center — Diagram Pack

## High-Level Product Architecture

```mermaid
flowchart LR
    U[User] --> S[Studio]
    S --> P[Prompt Composer]
    P --> PD[Prompt Dock and attached controls]
    PD --> PO[Popovers and overlays]
    S --> T[Modifier Tags]
    S --> R[References]
    S --> V[Variation Profiles]
    S --> G[Generation]
    S --> C[Floating Chat]
    G --> B[Batch Viewer]
    B --> H[History and Lineage]
    P --> H
    R --> H
    C --> H
    H --> A[Asset Library]
    A --> E[Focused Asset Editors]
    E --> S
    E --> C
    S --> PR[Projects and Work Sessions]
    PR --> A
    PR --> H
    PR --> C
    ST[Settings Modal] -. live configuration .-> S
    WF[Optional simple workflow] --> P
    WF --> R
    WF --> G
```

## Prompt Dock Settings Layers

```mermaid
flowchart TD
    D[Prompt dock] --> M[Model popover]
    D --> A[Add images]
    A --> U[Upload choice]
    A --> L[Asset-library modal]
    D --> Z[Preset-size popover]
    Z --> S[Square 1:1]
    Z --> P[Portrait 4:5]
    Z --> T[Story 9:16]
    Z --> W[Landscape 16:9]
    D --> C[Context side sheet]
    D --> E[Element collections modal]
    D --> G[Generate]
    M --> X[Escape or outside click closes and restores focus]
    Z --> X
    L --> Y[Escape or close button closes and restores focus]
    C --> Y
    E --> Y
```

## Optional Simple Workflow

```mermaid
flowchart LR
    P[Prompt] --> R[References]
    R --> C[Context or Style]
    C --> G[Generate]
    G --> O[Results]
    L[Accessible ordered-list editor] -. mirrors .-> P
    L -. mirrors .-> R
    L -. mirrors .-> C
    L -. mirrors .-> G
    L -. mirrors .-> O
```

## Main Creation Workflow — Swimlane

```plantuml
@startuml
|User|
start
:Enter or select prompt;
:Choose tags, references, styles,
preserve rules, and profiles;

|Local Rules Engine|
if (Prompt logic enabled?) then (yes)
  :Check deterministic conflicts;
  if (Conflicts found?) then (yes)
    |User|
    :Ignore, edit, or ask AI to balance;
  endif
endif

|User|
if (Improve prompt?) then (yes)
  |Prompt Agent|
  :Create improved version;
  |User|
  :Review diff;
  if (Accept?) then (yes)
    :Promote improved version;
  else (no)
    :Keep original;
  endif
endif

|User|
if (Analyze reference?) then (yes)
  |Image Analysis Agent|
  :Extract subjects, style, lighting,
camera, colors, and details;
  |User|
  :Choose what to keep, change,
or treat flexibly;
endif

|User|
:Review exact final prompt;
:Click Generate Image;

|Generation Provider|
:Generate batch;

|Application|
:Save prompt, settings, references,
batch, timestamps, and lineage;
:Open batch preview;

|User|
:Compare, favorite, reject, variate,
download, save preset, or reuse;
stop
@enduml
```

## Reference Intent Decision Tree

```mermaid
flowchart TD
    A[Add reference image] --> B{Analyze image?}
    B -->|No| C[Choose reference intent manually]
    B -->|Yes| D[Run on-demand analysis]
    D --> E[Show detected subjects, style, lighting, camera, colors, details]
    E --> F[User selects what matters]
    C --> G{Use whole image or selected area?}
    F --> G
    G -->|Whole image| H[Choose intent]
    G -->|Selected area| I[Crop or mask region]
    I --> H
    H --> J[Style]
    H --> K[Character identity]
    H --> L[Car or product identity]
    H --> M[Pose or composition]
    H --> N[Lighting or color palette]
    H --> O[Background or texture]
    H --> P[Specific detail]
    J --> Q[Attach reference chip to prompt]
    K --> Q
    L --> Q
    M --> Q
    N --> Q
    O --> Q
    P --> Q
    Q --> R[Save intent, selection, and usage to history]
```

## Asset Relationships

```mermaid
erDiagram
    PROJECT ||--o{ WORK_SESSION : contains
    PROJECT ||--o{ PROMPT : contains
    PROJECT ||--o{ CHAT : contains
    PROJECT ||--o{ BATCH : contains
    PROJECT ||--o{ ASSET : uses
    PROMPT ||--o{ PROMPT_VERSION : has
    PROMPT_VERSION ||--o{ BATCH : generates
    PROMPT_VERSION }o--o{ REFERENCE : uses
    PROMPT_VERSION }o--o{ PRESET : uses
    PROMPT_VERSION }o--o{ VARIATION_PROFILE : uses
    BATCH ||--o{ IMAGE : contains
    IMAGE ||--o{ IMAGE_VERSION : has
    IMAGE }o--o{ REFERENCE : becomes
    IMAGE }o--o{ PRESET : creates
    CHAT }o--o{ PROMPT_VERSION : discusses
    CHAT }o--o{ IMAGE : discusses
    CHAT }o--o{ PRESET : edits
    ASSET ||--o{ ASSET_EVENT : records
```

## History and Lineage

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Improved: Improve Prompt accepted
    Draft --> Generated: Generate Image
    Draft --> Preset: Save as preset
    Improved --> Generated: Generate Image
    Improved --> Variation: Create variation
    Improved --> Preset: Save as preset
    Generated --> SelectedImage: Select image
    Generated --> Variation: Variate batch or image
    Generated --> Reference: Use as reference
    SelectedImage --> Final: Mark final
    SelectedImage --> Variation: Variate
    SelectedImage --> Reference: Use as reference
    SelectedImage --> Preset: Save as preset
    Variation --> Generated: Generate variation batch
    Reference --> Generated: Generate with reference
    Final --> [*]
```

## Radial Menu Interaction

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Open: Hold bound mouse button
    Open --> Selecting: Move toward slice
    Selecting --> Execute: Release on valid slice
    Selecting --> Cancelled: Release in center
    Selecting --> Cancelled: Move beyond cancel radius
    Open --> Cancelled: Press Esc
    Selecting --> Cancelled: Press Esc
    Execute --> Idle
    Cancelled --> Idle
```

## Agent and Token-Control Flow

```mermaid
flowchart TD
    A[User clicks an AI action] --> B{Cached result valid?}
    B -->|Yes| C[Show cached output]
    B -->|No| D{Deterministic rule sufficient?}
    D -->|Yes| E[Run local rule engine]
    D -->|No| F{Deep analysis requested?}
    F -->|No| G[Run lightweight agent]
    F -->|Yes| H[Show scope and cost confirmation]
    H -->|Confirmed| I[Run deep agent]
    H -->|Cancelled| J[Stop]
    E --> K[Show result for review]
    G --> K
    I --> K
    K --> L{User accepts?}
    L -->|Yes| M[Apply change and create version]
    L -->|No| N[Keep original]
    M --> O[Cache output and log activity]
    N --> O
    C --> P[No additional token cost]
```
