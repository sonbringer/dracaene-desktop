# Analyze a design

[简体中文](SKILL.md) · English

Read the [framework](../../doc/en/framework.md) and the first two sections of the [workflow](../../doc/en/motion-workflow.md) from the repository root. For a discussion, deliver analysis and leave the project untouched. Carry forward confirmed scope. Check with the art director only when ambiguity affects implementation.

1. Restate the visible result and identify each layer using the glossary. Separate observed evidence from estimates. Apply local preferences only where relevant under the [documentation guide](../../doc/en/documentation.md).
2. Read the [catalog](../../doc/motions.json). Run `node scripts/motion/catalog.cjs` and query dependencies for relevant IDs, for example `node scripts/motion/catalog.cjs T04`. Check actual body parts, intervals, shared code and entry points in source. For trigger-only changes, start with [trigger configuration](../../desktop/runtime/settings.json). For character changes, compare the [draft](../../doc/character.json) with runtime support.
3. When [closing the discussion](../../doc/en/motion-workflow.md#closing-the-discussion), summarize changes, reuse scope and acceptance criteria if useful. Follow the [review guide](../../doc/en/art-direction.md#incomplete-references) to distinguish observed and estimated details in incomplete references. Use the [review sheet](../../doc/en/review-template.md) as a reminder. Avoid interviewing the user field by field or requiring separate approval of a summary. State anchoring scope separately for independent poses and motions.
4. For implementation tasks, proceed to reference analysis, production or integration within the agreed scope. Skip production for full reuse. Agreement on a plan alone leaves the catalog unchanged. Only the art director can anchor work.
