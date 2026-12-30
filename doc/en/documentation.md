# Documentation guide

[简体中文](../documentation.md) · English

Start with the [framework](framework.md) to identify design layers and the [workflow](motion-workflow.md) to carry out the work. All required steps, decisions and checks live in `doc/`. Agents can use [skills](../../skills/README_EN.md) to follow the same methods.

## Maintain each decision in one place

| Subject | Source | How to refer to it |
| --- | --- | --- |
| Project terms, layers and boundaries | [Framework](framework.md) | Use the Chinese and English names from the same row. |
| Reuse, revision, anchoring, registration and rollback | [Workflow](motion-workflow.md) | Link to the relevant steps from skills and contribution guides. |
| Space, support, skeleton and expressions | [Posing](modeling.md) | Link the method to its solver. |
| Comparing images and reporting verifiable conclusions | [Review guide](art-direction.md) | Publish only the [blank review sheet](review-template.md). Keep completed copies local. |
| Registered revisions, dependencies, angles, durations and inspiration | [Catalog](../motions.json) | Refer to items by ID and to revisions as `ID@R版本号`, replacing 版本号 with the revision number. |
| Characterization, proposed behaviors and live triggers | [Character draft](../character.json) and [trigger configuration](../../desktop/runtime/settings.json) | Distinguish proposals, implementations and teaching examples. |

For a new or revised concept, first put its **Chinese name, English name and scope** on one glossary row. Check references, configuration fields, examples, skills and tests. Keep each name unique in both languages. Preserve the exact spelling of APIs, filenames and interface labels. Relate new code fields to project terms and document migration where existing data depends on old fields.

Start public methods with a reproducible problem. Describe viewing conditions, actions and criteria. Limit examples to relevant differences and distinguish observed, estimated and authored material. Specify the model or test conditions for numbers. Keep version changes in the [changelog](../../CHANGELOG_EN.md) to avoid duplicating lists that go stale.

## Public methods and local records

- The project provides a [preferences template](preferences.example.md). Optionally fill in a copy at `.local/preferences.md`. Check applicability first and flag conflicts with the current design to the art director.
- Keep collaboration notes, feedback, unanchored candidates and review sheets in `.local/reviews/`. Write generated files to `.build/`. Both are ignored by default. Public PRs summarize relevant changes, verification results and anchoring scope only.
- Before committing, inspect `git status --short` and `git diff --cached`. Check ignore rules with `git check-ignore -v .local/preferences.md` and use `git ls-files -- .local/` to confirm that nothing there is tracked. Follow [Contributing](../../CONTRIBUTING_EN.md) for the public manifest, links and tests. Read the diff yourself. Automated checks cannot recognize personal observations in a public file.

## Sync a change

Chinese is the semantic baseline. You can propose a change in English first. If the meaning changes, work with a maintainer or agent to update Chinese and review both versions in the same PR. English copyedits alone need no Chinese change. Use Node.js at the repository root. The commands run offline without a model, translation service or agent. [pet-docs-sync](../../skills/pet-docs-sync/SKILL_EN.md) is optional.

1. Run `npm run docs:status` for additions, removals, stale translations and structural errors. Use `git diff` and `git diff --cached` to locate changed paragraphs. Compare a proposed contribution with its target branch. Status and check commands are read-only. `ZH` means the Chinese changed while the English wording stayed the same. `EN` means an English edit and `BOTH` means both changed. `NEW` and `REMOVED` mark additions and removals.
2. Check changed paragraphs, examples, dependencies and callers against the [glossary](framework.md). Translate prose and comments. Keep commands, code, IDs, revisions and key numbers consistent. Preserve real folder names and button labels and explain them where useful. Follow the links in each language. Preserve distinctions between observed, estimated, proposed, experimental and verified work.
3. After review, confirm a specific file with `npm run docs:sync -- README.md`, substituting its actual path. This records your review without generating a translation. Confirm English-only edits too. Normal confirmation refuses a Chinese-only change. If the English still applies after a formatting or punctuation change, give an accurate reason for that item with `npm run docs:sync -- README.md --unchanged "Chinese punctuation only"`. Reasons are public. Keep private notes out. There is no bulk confirmation.
4. Run `npm run docs:check` and `npm test`. Inspect and stage the documents, [sync record](../i18n.json) and allowlist changes together. Check the index per [Contributing](../../CONTRIBUTING_EN.md). Reviewers must check meaning, reasons for exceptions and completeness. CI checks structure and staleness. It cannot establish semantic equivalence.

## Files and records

- Use the `README_EN.md` suffix pattern for root documents and skill guides. Mirror `doc/*.md` under `doc/en/` with the same filename. Leave a blank line after the first heading, then link both ways using this page's format. Point body links to the corresponding page and section in the same language. Preserve shared source, license, data and external targets. Use inline code or fenced examples with a language label, inline Markdown links and ATX headings.
- Only `SKILL.md` registers a skill. Its sibling `SKILL_EN.md` is for reading. Separate languages with ` | ` in the description and each field of `agents/openai.yaml`. Keep the invocation identifier. In `AGENTS.md` the `<!-- English -->` marker separates the two sections. The PR template uses ` / ` on each line.
- Keep one [catalog](../motions.json) and one [character draft](../character.json). Add sibling fields with an `En` suffix for Chinese text, such as `nameEn` and `detailEn`. Preserve existing fields. Record revisions, durations, angles, dependencies, enums and voice language once. Structured text and skill UI fields are checked individually. Status identifies locations by ID. Confirming a file checks all its changes together. For an exception select one item from status, for example `npm run docs:sync -- "doc/motions.json#motions.T03.name" --unchanged "Chinese typography only"`.
- For additions, allow exact directories and filenames in `.gitignore`, add reciprocal links and confirm as above. For deletions remove both texts and allowlist entries, fix incoming references and drop the old record with `npm run docs:sync -- doc/old.md --remove`. Treat renames as a removal and an addition. Confirm removed fields with the rest of their shared file.
- The sync record stores SHA-256 digests of both reviewed texts. Input is UTF-8 with newlines normalized to LF, independent of Git's object format. An additional digest of whitespace-normalized English prevents blank lines from acknowledging a Chinese edit. The record excludes itself. Never delete it to clear stale warnings. When resolving conflicts, keep the last confirmed record and review the changes before confirming the affected items again.
