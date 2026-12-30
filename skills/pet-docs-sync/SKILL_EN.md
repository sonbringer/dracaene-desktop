# Sync Chinese and English docs

[简体中文](SKILL.md) · English

Read the [documentation guide](../../doc/en/documentation.md) and [glossary](../../doc/en/framework.md) from the repository root. Stay read-only for an assessment. Follow [Sync a change](../../doc/en/documentation.md#sync-a-change). No translation service is required.

1. Run `npm run docs:status`. Inspect working, staged and PR diffs to locate changes. Preserve existing edits. For additions, deletions and renames, check the public allowlist, language switches and incoming links.
2. Chinese is the semantic baseline. Distinguish English copyedits from design changes. Have a maintainer or agent reconcile Chinese where needed. Translate affected paragraphs, structured descriptions and examples in the same PR. Use glossary terms and preserve commands, IDs, actual filenames and status. Documentation edits alone leave motions, anchoring and runtime intact.
3. Follow the affected paths in both languages. Review meaning, data, limits of evidence and links by hand. Confirm one item at a time with `npm run docs:sync -- README.md`, substituting the actual path. If the English still applies, explain why for that item alone. Never reset all digests.
4. Run `npm run docs:check`, `npm test` and `npm run build`. Check staged files per [Contributing](../../CONTRIBUTING_EN.md). Report files, exceptions with reasons, results and unverified items. Leave approval to the maintainer.
