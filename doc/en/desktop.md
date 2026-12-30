# Standalone pet on macOS

[简体中文](../desktop.md) · English

## Using the app

This build targets Apple Silicon Macs running macOS 14 or later. You can use it without DSH or an account. The DMG is a local trial build with an ad hoc signature. It has no Developer ID signature or notarization. macOS may restrict first launch on other computers. To create the DMG from source, see [Build and test](#build-and-test).

1. Open the DMG. Drag **小挽昼** into Applications and launch it from there.
2. Choose the original **德蕾琪娜** folder you obtained and extracted, or its immediate parent. The app remembers the path. Leave the models and textures there.
3. The pet starts in Natural Idle at a downward pitch of 20°. The menu bar icon shows the two tufts of hair on her head. A warning triangle signals a loading or configuration error. If you cancel, choose the model again from the menu bar. Only the menu bar entry appears until usable assets are available.

Keep these exact names. Both PMX files must match the verified originals. Modified models, alternate outfits and other versions need separate verification.

```text
德蕾琪娜/
├── 德蕾琪娜.pmx
├── 武器.pmx
└── tex/
    ├── 体.png
    ├── 体2.png
    ├── 颜.png
    ├── 肌+.png
    ├── 发+.png
    └── 武器.png
```

| Input or menu entry | Result |
| --- | --- |
| Click the head or stroke it gently and reverse direction | Play Flower Hands, then return to idle. |
| Drag or scroll | Move the pet or adjust its global size. |
| Right-click → 坐盾 | Sit on the shield and hold. Click again to stand and retrieve the shield. |
| Right-click → 回到待机 | End a sustained motion. If seated, she stands up and retrieves the shield. |
| Right-click → 动作 | Play a motion once and return to idle. Stand up first if seated. |
| Right-click → 表情 | Choose the idle expression. Motions use their own expressions. |
| Right-click → 视角与大小 | Adjust pitch, yaw and size. 恢复 20° 俯角 restores automatic camera adjustment when seated. |
| Menu bar → 暂停动画 | Freeze and resume at the same point. Selecting a motion also resumes playback. |
| Menu bar → 隐藏小挽昼 | Hide the pet and stop animation, random timers and pointer sampling. Showing it preserves the pause state. |
| Menu bar → 完全鼠标穿透 | Pass all clicks to the window underneath. Disable this from the menu bar. |
| Menu bar → 找回小挽昼 | Show the pet, disable click-through and restore the initial position on the primary screen. |
| Right-click → 回到初始位置 | Reset position only, keeping the size if it fits on the current screen. |
| 重载配置 | Reload settings. Success resets size, angles and expression while keeping position. Failure preserves existing settings. |
| 退出小挽昼 | Quit completely. Reopening starts in Natural Idle and restores appearance, position and model path. |

The target is 60 fps. Actual refresh depends on display, scheduling and load. See [motion timings](../motions.json). Open **打开配置目录** in the menu bar to find `~/Library/Application Support/WanzhouPet/settings.json`. See the [example settings](../../desktop/runtime/settings.json). If parsing or validation fails at startup, the app tries the last good backup, then built-in defaults. It preserves the faulty file so you can fix it and reload.

## Build and test

Use an Apple Silicon Mac, Xcode Command Line Tools and Node.js 20.11 or later. Run `npm run package` from the root. Missing dependencies are installed from the lock file on first build. In a clean environment you can run `npm ci --ignore-scripts` first. Packaging requires no PMX files, textures, review directory or private assets.

- `npm test` and `npm run test:desktop` run the suite and standalone desktop tests.
- `npm run package` builds the app, audits resources and the local signature, then creates and verifies the disk image. Find it and the SHA-256 checksum in `dist/`. The previous package of the same name is backed up.
- For development, quit the installed app first. Use `npm run dev:mac` or double-click the preview script in the root. This requires Python 3. Set `PET_MODEL_DIR` to the model folder or use `assets/德蕾琪娜/`. Development and installed builds share app code. Runtime edits trigger a rebuild and self-check. Failure leaves the old window open. Development builds live under `.desktop-dev/`, including `previous.app`.
- Self-tests use isolated preferences. Set `PET_MODEL_DIR` and run `npm run test:mac` to build a temporary copy and clean it up afterward. To check the native window, graphics recovery and interactions directly, run `"/应用的实际路径/小挽昼.app/Contents/MacOS/Wanzhou" --check --model "/原版模型目录"`. Substitute the actual parent directory of the app and the original model directory.
- The installed app works offline. Quit and replace the app to update it. Keep the old version for manual rollback. Removing the app leaves your model, configuration directory and preferences intact.

## Cross-platform regression checks

The shared player handles motions, expressions, trigger decisions and transitions. After changes run `npm test` and `npm run test:desktop`. Tests read the current menu and check a continuous breathing timeline, both transition endpoints, pauses and consecutive selections. Both platforms reuse the same head-pat reversal samples.

| Change | What to retest |
| --- | --- |
| Shared motion or expression | Both shared test runs, runtime file comparison, affected motions and return to idle on Mac and Windows |
| Clicks, dragging, camera or window | Shared logic and real input, hit testing, scaling and preference restoration on affected platforms |
| Host, dependencies or packaging | Full platform build and regression, first import, restart and quit with the current artifact |

Windows has its own [native window and test scripts](windows.md). The Mac has its own window and `--check`. Select cases by change during development and verify on the target build before delivery. Distinguish fresh runs, historical evidence and unverified cases. Matching runtime files establish shared code parity. Verify OS click delivery on hardware.

## Code layout

The [desktop controller](../../desktop/runtime/controller.js) calls the [trigger selector](../../desktop/motion/triggers.js) and [motion player](../../desktop/motion/player.js). [Tracks](../../desktop/runtime/clips.js), [pose parameters](../../desktop/runtime/poses.js) and [motion evaluation](../../desktop/runtime/actions.js) use locally imported bones and expression channels. The [renderer](../../desktop/runtime/model.js) requests assets by filename from the host, without directory access. The [Mac window](../../desktop/mac/main.swift) manages file selection, display, menus and recovery.

Packaging uses [explicit build inputs](../../scripts/bundle.mjs). The app contains only its executable, default settings, rendering code, icon, third-party notices, app metadata and signature. Three.js and its bundled PMX parser come from pinned dependencies. Their notices ship with the app. The project's code uses [MIT](../../LICENSE), which excludes third-party assets.

## Repeatable performance sampling

Identify the app PID in Activity Monitor. Include its WebKit processes only if you can confirm ownership. Run `python3 scripts/mac/perf.py 1234 1235 --interval 5 --count 4` with actual PIDs. Measuring only the main process misses rendering costs. The script compiles a counter in a temporary directory and outputs aggregates. It leaves windows alone and never selects other apps' processes automatically.

Repeat measurements during Natural Idle, Stroll, the seated hold and while hidden. Keep window size, display scaling, power source and background load constant. CPU uses 100% per core, physical memory uses MiB and wakeups are per second. Process energy counter differences support comparisons on the same machine only. They cannot measure whole-device power and may read zero when unavailable. Review scripts use simulated time and cannot measure actual frame rate.
