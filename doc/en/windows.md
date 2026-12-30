# Standalone pet on Windows

[简体中文](../windows.md) · English

> The Windows x64 host is available for source builds and testing. The portable ZIP is under development. These are the target acceptance steps. Full package and cross-machine verification are pending.

## Environment and build

The host uses .NET 10, WPF, a WinForms tray icon and the Microsoft WebView2 `WebView2CompositionControl` visual composition control. The project pins `Microsoft.Web.WebView2` and tracks a NuGet lock file. To run a development build, install WebView2 Runtime and .NET 10 Desktop Runtime. Building requires Node.js 20.11 or later and the .NET 10 SDK.

Use PowerShell from the source root. Choose the steps you need. Complete asset-free tests before running cases that take desktop input.

```powershell
npm ci --ignore-scripts
npm test
npm run test:desktop
./scripts/windows/build.ps1
./scripts/windows/test.ps1
./scripts/windows/test.ps1 -HostCheck
./scripts/windows/smoke.ps1
./scripts/windows/run.ps1
```

`build.ps1` clears its generated `.build/windows`, calls `scripts/bundle.mjs` and verifies that only `stage.html`, `settings.json` and `ThirdParty.txt` reach `.build/windows/app/runtime`. The entry point is `WanzhouPet.exe`. Use `./scripts/windows/run.ps1 -Arguments @('--model', '原版模型目录')` with your original model directory for one launch, or select it from the tray. `--check` uses isolated preferences by default. Scripts pass `--test-home` for a separate temporary session. `--host-check` and character checks use a separate test instance and WebView2 profile. An existing test instance causes exit code 75 without sending a recovery notification to the everyday instance.

`test.ps1` generates the three shared files in `.build/windows/runtime` before building and running the asset-free host self-tests. You can run it on a fresh extraction. Tests cover theme icons, monitors at negative coordinates, filename allowlists, traversal, NTFS streams, junctions, incorrect PMX files, missing files and settings recovery. `test.ps1 -HostCheck` exercises real processes for contention, failure, timeout and success, waiting for GUI exit and checking each result. The success case uses a WebGL sphere, shared `petHitTest` and a separate underlying window to check input, safe interruption and blocked external navigation. `smoke.ps1` uses one `--test-home` session for two launches, instance counting and exit cleanup without taking over or recalling the everyday instance.

Build first for the real character checks. Replace the quoted placeholder with the verified original 德蕾琪娜 directory. Keep paths and evidence local.

```powershell
./scripts/windows/character-check.ps1 -Model '已校验的原版德蕾琪娜目录'
```

Isolated cases cover asset transfer, bitmap rendering, initialization failure and recovery, requests queued before initialization, fixed menu events, the full S04 hold and release, switching from sitting to Stroll, a 10-second frame rate sample and restarts after recovery or direct dragging. You can also run `WanzhouPet.exe --character-check --model <目录> --test-home <隔离目录> --result <结果文件>` with paths for the model, isolated home and result file. Logs and temporary files default to a separate temporary folder with spaces and Chinese characters in its name. Only `-EvidenceDirectory` saves local evidence. Use `-KeepLocalCaptures` for local visual review under the ignored `.test/character-captures`. Leave the mouse alone during testing. Cursor movement, keystrokes or unexpected processes or windows abort input.

## Check the bridge from another platform

With Chrome and the original model, set `PET_MODEL_DIR` per the [review setup](motion-workflow.md) and run `npm run review -- bridge`. This reads the C# host's startup script and simulates WebView2 messages in Chrome. It checks stale responses, asset requests, normalized coordinates, scrolling, menus and switching from sitting to Stroll. This covers the JavaScript protocol only. Verify the native window, drivers, DPI, click-through, mouse and package on Windows hardware.

## Use and quit

Choose the original character directory or its immediate parent on first launch. If you cancel, choose again from the tray. The app saves the path once the shared renderer loads successfully and leaves files in place. Click the head or gently stroke it and reverse direction to pat. Drag to move the window. Quit the everyday instance from the tray.

## Host boundaries

- `PetWindow` hosts only the shared `stage.html`, `settings.json` and `ThirdParty.txt`. It uses the shared renderer and motion implementation. The shared controller sets the default angle, 60 FPS target and pixel ratio.
- A WebView2 virtual host maps only that resource directory. There is no HTTP server. The host blocks other navigation and pop-ups, denies permission requests and checks message origins. Scripts receive JSON-serialized arguments only.
- `startPet` runs once after each trusted document loads. Reads carry a generation and request number. Native replies carry the generation too. Reloads invalidate old responses. Scripts handle rejection and a 30-second timeout.
- `ModelFolder` accepts only the relative names of the two PMX files and six textures in `Storage.swift`, limits each file to 32 MiB and verifies both PMX files against known SHA-256 digests. It rejects absolute paths, traversal, streams, junctions and symlinks. Asset paths stay outside the page.
- The transparent, borderless, always-on-top window does not activate. It switches click-through according to the live silhouette. Composition prevents a child HWND from intercepting input first. Ordinary page events and pointer polling handle input without global hooks. Physical pixels serve only for window placement and normalization. WebView coordinates receive no second DPI adjustment.
- The tray uses `TrayOnDark.ico` on dark taskbars and `TrayOnLight.ico` on light ones. If theme detection fails, it falls back to `Pet.ico`. It updates on theme changes. All three are embedded resources. `Pet.ico` also supplies the executable and window icons.
- Host settings and WebView2 data live in the current user's local app data. The original assets remain unchanged. Exclude models, textures, caches and machine paths from source and public diagnostics.

## Everyday controls and settings

- Right-click for 坐盾 (Sit on the Shield), 回到待机 (return to idle), 动作 (motions), 表情 (expressions), 视角与大小 (camera and size), 重载配置 (reload settings), 回到初始位置 (reset position) and 退出 (quit), in that order. The fixed sitting label has a hint to click again to retrieve the shield. Motion and expression lists come from the ready response.
- Pitch and yaw use separate continuous sliders. Manually setting 20° still locks the view. Only 恢复 20° 俯角 calls `petResetPitch`. Profile and unusual pitch angles use the same transparent margins as on Mac. Page coordinates always use the full viewport.
- One percentage controls global size. Scrolling resizes only on a shared `petHitTest` hit. A normal exit preserves position, logical viewport size, manual pitch, yaw and idle expression. Startup still plays T02. Older `host.json` files need no migration.
- Each user gets `settings.json` on first use and `settings.last-good.json` as the last good backup. JSON.parse receives configuration as data, without inserting it directly into scripts. A failed reload preserves the faulty file, existing menu and appearance. Success updates the backup and resets the appearance.
- The tray offers show/hide, pause/resume, full click-through, recovery, reload, configuration folder, about, licenses and quit. A second launch only recalls the existing instance. Explicit recovery resets position. Hiding or sleeping stops animation, random timers and sampling. Showing the pet preserves the user's pause choice.

## Build a portable trial package

In PowerShell at the source root, run the packaging script.

```powershell
./scripts/windows/package.ps1
```

The script copies an explicit list of working files into a clean directory, installs locked dependencies and builds a Release configuration that includes .NET. It writes a timestamped ZIP and SHA-256 file to `artifacts/` and preserves prior packages. Test builds define `WIN002_TEST`. Production excludes automated input, fault injection, performance probes and screenshot code. Test arguments cause a production build to exit with code 2.

Users on Windows x64 can run the ZIP without administrator rights, SDKs, Node, Python, Blender or the source tree. WebView2 Runtime must already be installed. If missing, the app shows an error and allows retry without downloading it. This workflow uses no MSI/EXE installer. Extract and run, then delete the extracted directory to remove the app. User settings and models remain.

Only run this input check on a ZIP you just built and verified by checksum. Substitute the actual ZIP filename and verified model directory.

```powershell
./scripts/windows/package-check.ps1 -Package 'artifacts/实际产物.zip' -Model '已校验原版目录'
```

Production checks use `WANZHOU_PET_HOME` for an isolated configuration directory. They normalize the model path with `Path.GetFullPath` and verify it exists so mixed separators do not confuse the folder dialog. Initial selection and tray reselection after cancellation use the same checks. The script requires a single visible writable path control supporting `ValuePattern` in the tested process and reads back the value. It verifies ownership of the confirmation button, activates it via UIA `InvokePattern` and checks that the dialog closes. Before automated input it confirms a unique tray icon, the menu owner process and the target item. Enabling click-through, passing a click and restoring input use the same timed stability check. Unexpected windows or user input stop the test. Each step logs separately. Screenshots are off by default. Explicit `-KeepLocalCapture` writes only to the ignored `.test` directory for local inspection. Do not touch the mouse during tests.
