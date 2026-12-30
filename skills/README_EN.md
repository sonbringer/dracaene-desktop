# Working with agents

[简体中文](README.md) · English

Developers can work directly from the [framework](../doc/en/framework.md) and [design and maintenance workflow](../doc/en/motion-workflow.md). Skills are optional. Follow the docs for terms and procedures and the [documentation guide](../doc/en/documentation.md) for maintenance.

## Design workflow

```mermaid
flowchart TD
    A[Propose design] --> B[Identify layers]
    B --> C[Find anchored revisions and implementations]
    C --> D{Decide scope of reuse}
    D -->|Full reuse| E[Keep existing revision]
    D -->|Partial reuse or revision or new entry| F[Check dependencies and changes and what to preserve]
    F --> G[Build candidate]
    G --> H[Compare and run regression checks]
    H --> I{Art director approves this revision and scope}
    I -->|Adjust| G
    I -->|Set aside| J[Keep candidate local]
    I -->|Approved| K[Anchor this pose or motion]
    K --> L{Dependent items awaiting review}
    L -->|Yes| G
    L -->|No| M[Register and check revision references]
    E --> N[Integrate and retest affected paths]
    M --> N
    N -->|New visual difference| F
    N -->|Passed| O[Check public scope and contribution rules]
```

Anchor independent poses before their dependent motions. Use full reuse when changing only trigger configuration. Discuss draft behaviors and characterization using the docs. Keep them out of the pose and motion catalog.

## Choose an entry point

| Task | Skill | Deliverable |
| --- | --- | --- |
| Can we reuse a design but delay the smile after she settles? | [pet-design](pet-design/SKILL_EN.md) | Layers, source revisions, impact and checks |
| How do we pose the whole body from a view of the face and shoulders? | [pet-pose-reference](pet-pose-reference/SKILL_EN.md) | Full-body pose, visible events and estimates |
| Extend only the hold without changing hand speed | [pet-motion-author](pet-motion-author/SKILL_EN.md) | Reversible candidate and local preview |
| Why do the feet slide when she changes support? | [pet-motion-review](pet-motion-review/SKILL_EN.md) | Comparison, timestamps, regression checks and pending decisions |
| Check public files and build results | [pet-release-check](pet-release-check/SKILL_EN.md) | Scope, licenses, asset-free build and evidence for both platforms |
| Which translations changed? | [pet-docs-sync](pet-docs-sync/SKILL_EN.md) | Affected pairs, translation review, confirmation records and validation |

You can point an agent to a file from the repository root. For example, “Read `skills/pet-design/SKILL_EN.md` and identify poses and motions this design can reuse. Analysis only.” You can also start with production or review, keeping earlier decisions and filling in any missing reuse and scope checks.

For invocation by name, copy the desired skill directory into the project's `.agents/skills/`, including `SKILL.md`, `SKILL_EN.md` and `agents/`. Compare existing skills with the same name first. Check available skills in a new session. Only `SKILL.md` registers the skill. Maintain the source here and update installed copies separately. Links assume the source layout. When using installed copies, locate `doc/` from the repository root and use its English pages.

The [local preferences template](../doc/en/preferences.example.md) is optional. Keep completed preferences, collaboration history and individual reviews out of skills.
