# Build a candidate revision

[简体中文](SKILL.md) · English

Read the [framework](../../doc/en/framework.md) and [workflow](../../doc/en/motion-workflow.md) from the repository root. Check the [catalog](../../doc/motions.json) against design decisions. Resolve gaps in reuse, retained elements and affected items using the first two workflow sections. Leave the project untouched for conceptual questions.

1. Preserve the previous anchored revision and rollback point. Follow the [posing guide](../../doc/en/modeling.md) for full-body poses. Distinguish independent poses from key poses internal to a motion. Preview both together if useful. Anchor independent poses before dependent motions.
2. Implement the change following the candidate revision section. Check playback and source curve times when editing tracks. For shared solvers, check callers beyond the catalog. Keep poses and motions intact on trigger-only changes.
3. Use the [review guide](../../doc/en/art-direction.md) to check the full body at normal speed, contacts and endpoints. Run applicable workflow checks and record actual results and gaps. Keep one window and Natural Idle on startup in development and trials. Preserve the user's global scale and manual camera settings.
4. Deliver a local preview, candidate revision, differences and estimated details. Wait for anchoring before updating the catalog. Leave original models and host software signatures intact.
