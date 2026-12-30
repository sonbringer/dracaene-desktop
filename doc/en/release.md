# Pre-release checks

[简体中文](../release.md) · English

See the [changelog](../../CHANGELOG_EN.md) for the current version. Verify source, platform trials and signed distribution packages separately. GitHub Actions runs Linux tests and the Windows build and self-tests. It neither uploads artifacts nor creates a release.

## 1. Confirm the candidate

- Check `git branch --show-current`, `git remote get-url origin`, `git var GIT_AUTHOR_IDENT` and the authenticated account. The author name and GitHub login may differ. Submit routine changes from development branches to protected `main` via PR. See [Contributing](../../CONTRIBUTING_EN.md).
- Compare versions in `package.json`, the npm lock file, the Windows project and app manifest. Check the changelog, third-party notices and [MIT License](../../LICENSE). Keep signing keys, certificates, developer accounts, access tokens and device identifiers out of the code.
- Run `git status --short`, `git diff --cached --check` and `npm run check:source`. The checker reads the actual Git index and excludes unstaged edits. Follow the [documentation guide](documentation.md) to check tracked docs for personal notes and verify that preference templates and review sheets are blank. Check history for past assets and credentials. Rebuild the candidate from clean sources if needed. See [Contributing](../../CONTRIBUTING_EN.md) for adding public files.

## 2. Retest without assets

Check out the same candidate in an empty directory without models, working notes or local dependencies. To test the staged version, run the following commands. A `git checkout-index` copy lacks Git metadata, so run index checks in the source repository.

```sh
git write-tree
work=$(mktemp -d)
git checkout-index --all --prefix="$work/"
(cd "$work" && npm ci --ignore-scripts && npm test && npm run build)
```

Only `stage.html`, `settings.json` and `ThirdParty.txt` belong in the shared runtime directory. Compare their SHA-256 digests across platforms. Confirm that the runtime page requests assets by filename from the selected folder and contains no model data or preview media. Keep docs, skills and review tools in the source tree. For visual review check the [model and motions](motion-workflow.md) and exclude local outputs from distribution.

## 3. Verify each platform

| Platform | Checks and delivery |
| --- | --- |
| [macOS](desktop.md) | On Apple Silicon, run `npm run package`. Check the DMG and SHA-256, app file list and signature type. Supply a model and run `npm run test:mac`. Verify notarization, Developer ID and first launch on another machine separately. |
| [Windows](windows.md) | Check the lock with `dotnet restore desktop/windows/WanzhouPet.csproj --locked-mode -r win-x64`, then build and run self-tests, HostCheck, smoke and character input checks. Create a portable ZIP with `npm run package:windows` and run `scripts/windows/package-check.ps1`. In a fresh environment verify first import, cancel and reselect, tray, recovery from click-through, scaling, restart, single instance and exit. Check the actual artifact digest, signature and WebView2 notices. |

On macOS, `codesign --sign -` provides a local ad hoc signature only. Windows has no distribution signing workflow yet. Before formal distribution, configure signing identities and environments separately. Report actual signature, notarization and cross-machine results. Checksums only compare file contents.

### macOS pre-merge verification

For PRs that affect macOS, the owner reviews the changes and verifies a clean checkout of the latest PR commit on an Apple Silicon Mac. Record `git rev-parse HEAD`, run the [common checks](../../CONTRIBUTING_EN.md#local-checks), then run these commands from the repository root.

```sh
work=$(mktemp -d)
zsh scripts/mac/build.sh "$work/小挽昼.app"
```

Retest the affected [desktop features](desktop.md#cross-platform-regression-checks). For runtime changes, set `PET_MODEL_DIR` locally and run `npm run test:mac`. For packaging changes, check the DMG as described above. The owner records the commit, coverage and outcome in the PR, omitting local paths and raw logs. Repeat verification if later commits affect anything tested. The owner confirms this step at merge time. GitHub does not evaluate it automatically.

## 4. Receive changes from another platform

Record the baseline, changed files and package digest. Inspect changes in isolation. Separate host edits from shared changes. Check relative paths, PowerShell encoding and build outputs when moving files into `scripts/windows/`. Compare runtime files again after shared player updates. Prior results apply only to prior versions. List missing packages, hardware tests or art approval individually as outstanding.

## 5. Main branch and merging

An empty repository needs initialization once. After explicitly agreeing to publish the source, the owner creates `main`, confirms it is the default and checks [code owners](../../.github/CODEOWNERS) and the [CI workflow](../../.github/workflows/ci.yml). Only the owner can perform the initial creation because there is no PR base yet. All subsequent changes go through PRs.

1. Verify that protection targets only `refs/heads/main`. Prohibit direct updates, force pushes and deletion. All PRs, including the owner's, must pass CI.
2. Confirm the development branch is current with `main` and that GitHub Actions reports success for `test` and `native (windows-latest)`. If macOS is affected, also check the [owner’s local verification](#macos-pre-merge-verification). Update required checks alongside changes to job names or platforms to avoid waiting for obsolete checks.
3. Confirm that `.github/CODEOWNERS` on the target branch covers every path. Check author, merger and latest approvals against [review and merge rules](../../CONTRIBUTING_EN.md#review-and-merge). GitHub grants review exemptions to the person merging. Project policy restricts use to the owner personally merging their own PR. Other contributors need valid approval from @sonbringer. Only the approval step is exempt. The PR, CI and any applicable local verification and art review remain mandatory.
4. Use Squash and merge. Confirm the post-merge `main` build passes and check the intended commit and artifacts. GitHub automatically removes eligible development branches.

## 6. Decide whether to release

Keep a local record of the source tree ID, platforms, build and test results, signing status and outstanding work. Decide on merging and public release separately. Create a Release or distribute artifacts only with explicit maintainer authorization.
