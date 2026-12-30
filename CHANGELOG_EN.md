# Changelog

[简体中文](CHANGELOG.md) · English

## Unreleased

- Chinese and English documentation now ship together with a [sync guide](doc/en/documentation.md), offline checks and the `pet-docs-sync` skill.

## 0.1.0 · 2026-12-30

This first version focuses on the standalone framework and the workflow from gameplay reference through implementation and synchronized review to desktop interaction. The pose and motion library contains a few examples. Trigger configuration plays motions directly. This version has no separate behavior module.

- A shared 3D player, a macOS host and a Windows x64 host still under development. Users select the model locally.
- Two full-body poses and six motions. Transitions that preserve the idle phase are experimental.
- Design, authoring and review guides and skills cover curve checks, gameplay comparisons, host self-tests and builds without a model.
- The [catalog](doc/motions.json) uses `uses` to record the scope and source revision of each dependency. If you used an early draft, change the motion type you read from `animation` to `motion`. The pose type remains `pose`.
- A script builds self-contained Windows ZIPs. The migrated production package still needs regression testing on hardware. Local macOS trial builds use ad hoc signing only.
