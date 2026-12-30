# 独立桌宠 · Windows

简体中文 · [English](en/windows.md)

> Windows x64 宿主目前供源码构建与测试。便携 ZIP 正在调试，本文列出目标验收步骤，完整打包与跨机复验待完成。

## 环境与构建

Windows 宿主使用 .NET 10、WPF、WinForms 托盘和 Microsoft WebView2 的 `WebView2CompositionControl` 视觉合成控件。项目固定 `Microsoft.Web.WebView2` 版本并提交 NuGet 锁文件。运行电脑需要 WebView2 Runtime 和 .NET 10 Desktop Runtime。构建机需要 Node.js 20.11 或更高版本及 .NET 10 SDK。

在源码根目录的 PowerShell 中按需执行。先完成无素材测试，再单独运行需要桌面输入的用例。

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

`build.ps1` 清理自己生成的 `.build/windows`，调用 `scripts/bundle.mjs`，仅将 `stage.html`、`settings.json`、`ThirdParty.txt` 发布到 `.build/windows/app/runtime`，并检查多余文件不会进入产物。入口为 `WanzhouPet.exe`。可以用 `./scripts/windows/run.ps1 -Arguments @('--model', '原版模型目录')` 指定一次目录。正常启动也可从托盘选择目录。`--check` 默认使用隔离配置。测试脚本通过 `--test-home` 指定独立临时会话。`--host-check` 与角色验收使用独立测试单实例和 WebView2 数据目录，已有测试实例返回 75，不发送日用找回通知。

`test.ps1` 先为当前项目生成 `.build/windows/runtime` 中的三个共享资源，再构建并运行无素材宿主自测，可直接用于全新解压后的首次测试。覆盖主题图标、负坐标副屏、文件名白名单、路径穿越、NTFS 数据流、目录联接、错误 PMX、缺失文件和配置恢复。`test.ps1 -HostCheck` 验证测试占用、失败、超时和成功四条实际进程路径，逐一等待 GUI 退出并核对本次结果。成功路径使用真实 WebGL 球体、共享 `petHitTest` 和独立下层窗口验证真实输入、安全中断及外部导航拦截。`smoke.ps1` 用同一个 `--test-home` 会话验证两次启动、实例数和退出清理，不占用或找回日用实例。

下面的真实角色验收需要先构建。路径和证据仅在本机使用。

```powershell
./scripts/windows/character-check.ps1 -Model '已校验的原版德蕾琪娜目录'
```

该命令按隔离用例验证实际素材传输、位图呈现、初始化失败与恢复、初始化前排队、固定菜单事件、S04 完整保持与释放、坐盾改散步、10 秒帧率、找回重启和直接拖动重启。完整交互回归也可直接运行 `WanzhouPet.exe --character-check --model <目录> --test-home <隔离目录> --result <结果文件>`。默认日志和临时文件位于带空格与中文的独立临时目录。只有显式指定 `-EvidenceDirectory` 才写本地证据。`-KeepLocalCaptures` 仅在本项目忽略的 `.test/character-captures` 保留画面供本机人工核查。测试开始时不要操作鼠标。光标移动、用户按键、非预期进程或窗口都会中止本轮输入。

## 在其他平台检查消息协议

准备本机 Chrome 与原版模型，按[审片环境](motion-workflow.md)设置 `PET_MODEL_DIR` 后运行 `npm run review -- bridge`。该命令读取当前 C# 宿主的启动脚本，在 Chrome 中模拟 WebView2 消息，检查过期回复、素材请求、归一化坐标、滚轮、菜单和从坐盾切换到散步。此结果只反映 JavaScript 协议。Windows 原生窗口、驱动、DPI、穿透、鼠标和安装包都须在目标设备验证。

## 使用与退出

首次启动时选择原版人物目录，也可以选择直接包含它的父目录。取消后可从托盘重新选择。只在共享渲染器加载成功后保存目录，素材保留在原处。单击头部或轻划折返触发摸头，拖动移动窗口。结束日用实例请从托盘退出。

## 宿主边界

- `PetWindow` 只托管共享构建产生的 `stage.html`、`settings.json` 和 `ThirdParty.txt`，没有另一份渲染或动作实现。默认视角、60 FPS 目标和像素比例均由共享控制器决定。
- WebView2 使用仅映射上述资源目录的虚拟主机，不启动 HTTP 服务。宿主拦截其他导航和弹窗、拒绝权限请求，并校验消息来源。脚本只用 JSON 序列化参数。
- `startPet` 在每个受信文档载入后调用一次。读取请求包含代次和编号。原生响应也带代次，重新载入及过期响应会被丢弃。脚本处理拒绝与 30 秒超时。
- `ModelFolder` 只接受 `Storage.swift` 中的两份 PMX 和六张贴图相对名，逐文件限制为 32 MiB，并校验两份 PMX 的既有 SHA-256。拒绝绝对路径、路径穿越、数据流、目录联接和符号链接。素材路径不会传给网页。
- 窗口为透明、无边框、置顶且不激活。顶层窗口按实时轮廓切换穿透样式，视觉合成控件避免子 HWND 抢先接收输入。输入由普通页面事件和光标轮询获取，没有全局键鼠钩子。屏幕物理像素只用于窗口位置与归一化，WebView 坐标不重复乘 DPI。
- 深色系统任务栏使用 `TrayOnDark.ico`，浅色使用 `TrayOnLight.ico`，读取不到主题时回退 `Pet.ico`，系统主题变化时更新。三份图标直接作为资源嵌入，`Pet.ico` 同时是 exe 和窗口图标。
- 宿主配置和 WebView2 用户数据位于当前用户的本地应用数据目录。原始素材不被修改，模型、贴图、缓存和本机路径不进入源码或公开的诊断信息。

## 日用功能与配置

- 右键依次提供坐盾、回到待机、动作、表情、视角与大小、重载配置、回到初始位置和退出。坐盾名称固定，提示说明再次点击收盾。动作与表情均来自 ready 返回值。
- 上下、左右是独立连续滑杆。手动设置 20° 仍锁定，只有“恢复 20° 俯角”调用 `petResetPitch`。侧脸和特殊俯角使用与 Mac 一致的透明边距，网页坐标始终相对完整视口。
- 大小使用同一全局百分比，滚轮只在共享 `petHitTest` 命中角色时调整。位置、逻辑视口大小、手动俯角、左右角和待机表情在正常退出后恢复。启动动作仍为 T02。旧 `host.json` 不需要迁移。
- 每用户目录首次创建 `settings.json`，最近可用备份为 `settings.last-good.json`。配置 JSON 作为数据经 JSON.parse 传入，不直接拼接进脚本。重载失败保留坏文件、旧菜单和外观。成功才更新备份并恢复默认外观。
- 托盘提供显示/隐藏、暂停/继续、完全穿透、找回、重载、配置目录、关于、许可与退出。普通二次启动只唤回，显式找回才重置位置。隐藏和休眠停止动画、随机计时和采样，显示保留用户的暂停选择。

## 一键试用包

在源码根目录的 PowerShell 中运行打包命令。

```powershell
./scripts/windows/package.ps1
```

该入口按当前工作副本的明确源文件清单创建干净源码副本，安装锁定依赖，使用 Release 配置构建自带 .NET 的便携版，并生成带时间戳的 ZIP 与 SHA-256 文件。产物位于 `artifacts/`。已有产物不会被覆盖。测试构建使用 `WIN002_TEST`，生产发布排除所有自动输入、故障注入、性能探针和截图代码。日用包遇到这些测试参数会退出并返回 2。

ZIP 面向普通 Windows x64 用户，不需要管理员、SDK、Node、Python、Blender 或源码目录。需要本机已有 WebView2 Runtime。缺失时显示错误并允许重试，不联网自动安装。当前没有使用 MSI/EXE 安装器，ZIP 解压后即可运行，删除解压目录会移除程序，用户配置和模型仍保留。

只对自己本次构建并核过摘要的 ZIP 执行下面的输入验收。

```powershell
./scripts/windows/package-check.ps1 -Package 'artifacts/实际产物.zip' -Model '已校验原版目录'
```

生产验收通过 `WANZHOU_PET_HOME` 指定独立配置目录，避免接触日用配置。测试入口先用 `Path.GetFullPath` 规范化模型路径并确认目录存在，避免混合路径分隔符被系统目录框视为无效名称。首次直选和取消后的托盘重选共用目录对话框校验。只使用本进程唯一可见、可写且支持 `ValuePattern` 的路径控件，写入后读回。确认按钮属于本次进程，使用 UIA `InvokePattern` 并检查对话框关闭。自动输入前确认唯一托盘图标、菜单所属进程和目标项。穿透开启、穿透点击、取消后恢复使用同一个带超时的稳定目标确认，发现用户输入或不明窗口即停止。各独立步骤分别记录结果。默认不保存截图。显式 `-KeepLocalCapture` 只写项目忽略的 `.test`，仅供本机核对。测试期间不要操作鼠标。
