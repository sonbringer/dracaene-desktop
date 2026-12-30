# Contributing

[简体中文](CONTRIBUTING.md) · English

Use Issues to point out problems with art terminology, observations or code, or submit a pull request (PR). Describe the situation, actual and expected results and how to reproduce them. The project's own work uses the [MIT License](LICENSE). Only submit material you have the right to publish.

## Open a PR from a development branch

`main` is protected. Everyone, including maintainers and contributors using agents, starts from the latest `main`. Collaborators with write access can branch here. Otherwise, fork the repository and submit a PR from your branch to `main` in this repository.

Keep each PR focused. For example, separate gait adjustments from Windows tray fixes to simplify review and testing. Put reusable tools in `scripts/`, methods in `doc/` and agent skills in `skills/`.

## Design and documentation changes

Use the [framework](doc/en/framework.md) to identify the layers involved. Follow the [workflow](doc/en/motion-workflow.md) to find reusable revisions and check the impact. In a local [review sheet](doc/en/review-template.md), distinguish observed, estimated and authored details. Anchor a pose or motion only after the art director explicitly approves that revision and scope, then update the [catalog](doc/motions.json). Review any subsequent visual changes again.

Use a draft PR to discuss the approach. Describe dependencies, affected entry points and verification coverage. Keep preferences and review notes local. Follow the [documentation guide](doc/en/documentation.md) for terms, examples and links. You can work directly from the docs. Agent skills are optional.

You can propose changes in English. Chinese is the semantic baseline. Work with a maintainer or agent to reconcile both languages in the same PR. Run `npm run docs:status`, review each change and follow the [sync procedure](doc/en/documentation.md#sync-a-change) before marking the PR ready.

## Local checks

New files are ignored by default. Once you know a file is safe to publish, allow each parent directory and the exact filename in `.gitignore`. Stage the intended files, then run the following commands from the repository root.

```sh
git diff --cached --check
npm run check:source
npm ci --ignore-scripts
npm test
npm run build
```

Repeat the relevant [release checks](doc/en/release.md) on affected platforms. List what you tested and what remains unverified. Keep models, textures, game recordings, audio, exported pages, credentials, device identifiers, absolute local paths and private handoffs out of the repository. Use synthetic examples that are safe to share. See [security reporting](SECURITY_EN.md) for sensitive issues.

## Review and merge

- **All PRs** must be up to date with `main` and pass Linux tests and the Windows build and self-tests on GitHub. Changes to character motions also require art direction approval. Direct pushes, force pushes and deletion of `main` are prohibited.
- **Changes affecting macOS** include Mac host code, build scripts and shared code that affects the Mac. Explain the impact and retest steps in the PR. Contributors do not need a Mac. Before merging, the owner follows the [local verification steps](doc/en/release.md#macos-pre-merge-verification) on the latest commit and records the outcome.
- **PRs from other contributors** need approval from the repository owner [@sonbringer](https://github.com/sonbringer). New reviewable changes invalidate previous approvals. Request another review.
- **The owner's own PRs** may use the review exemption only when the owner personally checks and merges them. The PR process, CI and any applicable local macOS verification and art review still apply.
- **Squash and merge** keeps one commit per PR on the main branch. Summarize the change in the title. GitHub automatically removes eligible development branches after merging.
