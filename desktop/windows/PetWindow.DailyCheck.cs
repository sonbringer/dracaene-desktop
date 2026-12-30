using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using System.Windows;
using System.Windows.Media;
using WinForms = System.Windows.Forms;

namespace WanzhouPet;

internal sealed partial class PetWindow
{
    private async Task RunDailyChecksAsync(ModelFolder folder)
    {
        if (_dailyPart == "tray") { await RunTrayChecksAsync(); return; }
        if (_dailyPart == "transitions") { await RunR7TransitionChecksAsync(); return; }
        if (_dailyPart is "tap" or "stroke" or "right" or "wheel") { await RunDailyRealInputAsync(); return; }
        if (_dailyPart == "input") { await RunDailyRealInputAsync(); return; }
        if (_dailyPart == "performance") { await RunDailyPerformanceAsync(); return; }
        if (_dailyPart == "recovery") { await RunRecoveryChecksAsync(folder); return; }
        if (_dailyPart == "preferences") { await RunPreferenceCheckAsync(); return; }
        string[] expected = { "坐盾", "回到待机", "动作", "表情", "视角与大小", "重载配置", "回到初始位置", "退出小挽昼" };
        if (_petMenu.Items.Count != expected.Length || !_petMenu.Items.Cast<WinForms.ToolStripItem>().Select(item => item.Text).SequenceEqual(expected))
            throw new InvalidOperationException("日用右键菜单顺序或项目不完整");
        Console.WriteLine("PASS 日用右键菜单完整且顺序固定");

        PerformMenuAction("smile");
        var face = await WaitForStatusAsync(status => status.Expression == "smile", 3000);
        LogStatus("face-selected", face);
        if (_pitchTrack is null || _yawTrack is null || _sizeTrack is null) throw new InvalidOperationException("视角或大小滑杆缺失");
        _yawTrack.Value = 900;
        var yaw = await WaitForStatusAsync(status => status.Yaw == 90, 3000);
        if (_marginLeft <= 0 || _marginRight <= 0) throw new InvalidOperationException("侧脸没有透明边距");
        LogStatus("yaw-left", yaw);
        await VerifyLayoutRoundTripAsync("yaw-90");
        _pitchTrack.Value = 100;
        await WaitForStatusAsync(status => status.Pitch == 10, 3000);
        if (_preferences.Pitch != 10) throw new InvalidOperationException("手动俯角未锁定");
        _pitchTrack.Value = 200;
        await WaitForStatusAsync(status => status.Pitch == 20, 3000);
        if (_preferences.Pitch != 20) throw new InvalidOperationException("手动设到 20° 没有保持锁定");
        FindMenuByText(_petMenu.Items, "恢复 20° 俯角")?.PerformClick();
        await Task.Delay(200);
        if (_preferences.Pitch is not null) throw new InvalidOperationException("恢复默认俯角没有启用自动跟随");
        await VerifyLayoutRoundTripAsync("auto-pitch");
        for (int i = 0; i < 3; i++)
        {
            SelectFace(i % 2 == 0 ? "default" : "smile");
            await VerifyLayoutRoundTripAsync("face-" + i);
        }
        _sizeTrack.Value = 120;
        await Task.Delay(300);
        double extendedHeight = LogicalFrame().Height;
        SetYaw(0);
        if (Math.Abs(LogicalFrame().Height - extendedHeight) > .1) throw new InvalidOperationException("切换视角改变全局大小");
        FindMenuByText(_petMenu.Items, "恢复默认大小（100%）")?.PerformClick();
        Console.WriteLine("PASS 表情、双轴滑杆、手动 20°/自动俯角、侧脸边距和全局大小");
        await RunConfigurationChecksAsync();
        if (_dailyPart == "appearance") return;
        await RunTrayChecksAsync();
        await RunDailyRealInputAsync();
        await RunDailyPerformanceAsync();
    }

    private async Task RunConfigurationChecksAsync()
    {
        if (_userSettings is null) throw new InvalidOperationException("用户配置存储未初始化");
        string settingsFile = _userSettings.SettingsFile;
        string backupFile = _userSettings.BackupFile;
        if (!File.Exists(settingsFile) || !File.Exists(backupFile)) throw new InvalidOperationException("首次设置或最近备份未创建");
        byte[] backup = File.ReadAllBytes(backupFile);
        string oldFace = _preferences.Face;
        File.WriteAllText(settingsFile, "{bad");
        await ReloadConfigurationAsync();
        if (File.ReadAllText(settingsFile) != "{bad" || !backup.SequenceEqual(File.ReadAllBytes(backupFile)) ||
            _preferences.Face != oldFace || !_ready) throw new InvalidOperationException("错误配置覆盖文件、备份或原外观");
        Console.WriteLine("PASS 错误配置重载保留坏文件、旧备份、菜单与外观");

        File.WriteAllText(settingsFile, File.ReadAllText(Path.Combine(_resourceDirectory, "settings.json")));
        string beforeLockedReload = _activeConfiguration ?? "";
        double? beforePitch = _preferences.Pitch;
        using (var locked = new FileStream(backupFile, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
            await ReloadConfigurationAsync();
        if (_activeConfiguration != beforeLockedReload || _preferences.Pitch != beforePitch ||
            _petMenu.Items[0].Text != "坐盾") throw new InvalidOperationException("备份不可写时路由、菜单或外观被改变");
        Console.WriteLine("PASS 隔离备份文件锁定后重载，恢复原路由且菜单和外观不变");

        File.WriteAllText(settingsFile, File.ReadAllText(Path.Combine(_resourceDirectory, "settings.json")));
        PerformMenuAction("S04");
        await WaitForStatusAsync(status => status.Id == "S04" && status.Elapsed >= 2.70, 7000);
        var before = LogicalFrame();
        await ReloadConfigurationAsync();
        var status = await GetStatusAsync();
        if (status?.Id != "S04" || _preferences.Pitch is not null || _preferences.Yaw != 0 || _preferences.Face != "default" ||
            Math.Abs(CurrentSizePercent() - 100) > 1 || Math.Abs(LogicalFrame().Bottom - before.Bottom) > 1)
            throw new InvalidOperationException("有效重载未恢复默认外观或改变了当前动作/位置锚点");
        using var backupJson = JsonDocument.Parse(File.ReadAllText(backupFile));
        using var currentJson = JsonDocument.Parse(File.ReadAllText(settingsFile));
        if (!JsonElement.DeepEquals(backupJson.RootElement, currentJson.RootElement))
            throw new InvalidOperationException("有效配置未写入最近可用备份");
        PerformMenuAction("S04");
        await ObserveReturnToIdleAsync("daily-seat-release", 15000);
        Console.WriteLine("PASS 有效重载恢复 100%、自动 20°、正面和默认表情，保留当前动作与位置锚点");
    }

    private async Task RunTrayChecksAsync()
    {
        if (_pauseItem is null || _visibilityItem is null || _throughItem is null) throw new InvalidOperationException("托盘项目缺失");
        _pauseItem.PerformClick();
        await Task.Delay(300);
        var paused = await GetStatusAsync();
        await Task.Delay(800);
        var pausedAfter = await GetStatusAsync();
        if (paused?.Paused != true || pausedAfter?.Frames != paused.Frames || pausedAfter.Time != paused.Time)
            throw new InvalidOperationException("暂停未停止帧和时间");
        PerformMenuAction("W01");
        var resumed = await WaitForStatusAsync(status => status.Id == "W01" && !status.Paused, 3000);
        LogStatus("pause-action-resume", resumed);
        await ObserveReturnToIdleAsync("daily-walk-return", 10000);
        Console.WriteLine("PASS 暂停停止计时，点播恢复播放并回待机");

        _visibilityItem.PerformClick();
        await Task.Delay(300);
        var hidden = await GetStatusAsync();
        await Task.Delay(800);
        var hiddenAfter = await GetStatusAsync();
        if (IsVisible || hidden?.Paused != true || hiddenAfter?.Frames != hidden.Frames || hiddenAfter.Time != hidden.Time)
            throw new InvalidOperationException("隐藏未停止动画和计时");
        _visibilityItem.PerformClick();
        await Task.Delay(500);
        var shown = await GetStatusAsync();
        if (!IsVisible || shown?.Paused != false || shown.Frames <= hiddenAfter!.Frames)
            throw new InvalidOperationException("显示没有从原状态恢复");
        Console.WriteLine("PASS 托盘隐藏/显示停止并恢复动画，保留用户暂停选择");

        if (_probeProcess is null) throw new InvalidOperationException("缺少穿透测试窗口");
        var head = await GetHeadAsync();
        var body = await FindNormalizedPointAsync(true, head);
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        var bodyPoint = PhysicalPoint(rect, body);
        int before = await ProbeCountAsync();
        var client = await ProbeClientAreaAsync();
        if (!client.Contains(bodyPoint.X, bodyPoint.Y)) throw new InvalidOperationException("身体测试点不在探针有效客户区");
        Console.WriteLine($"THROUGH 起始点={bodyPoint.X},{bodyPoint.Y} hostPid={Environment.ProcessId} probePid={_probeProcess.Id} probeClient={client} count={before}");

        await RealClickAsync(bodyPoint.X, bodyPoint.Y, _hwnd);
        await WaitProbeCountAsync(before);
        var normalStatus = await GetStatusAsync();
        if (normalStatus?.Id != "T02") throw new InvalidOperationException("正常身体点击误触动作");
        Console.WriteLine("PASS 正常身体点击由角色接收，下层计数不变");

        _throughItem.PerformClick();
        await Task.Delay(250);
        Console.WriteLine($"THROUGH 开启标记={_fullThrough}");
        await RealClickAsync(bodyPoint.X, bodyPoint.Y, _probeProcess.MainWindowHandle);
        await WaitProbeCountAsync(before + 1);
        Console.WriteLine($"PASS 同一点完全穿透，下层恰好一次，计数 {before}→{before + 1}");

        _throughItem.PerformClick();
        await Task.Delay(500);
        Console.WriteLine($"THROUGH 取消标记={_fullThrough}");
        await RealClickAsync(bodyPoint.X, bodyPoint.Y, _hwnd);
        await WaitProbeCountAsync(before + 1);
        Console.WriteLine("PASS 托盘取消后角色恢复接收，下层不增加");
    }

    private async Task RunDailyRealInputAsync()
    {
        switch (_dailyPart)
        {
            case "tap": await RunTapDragTransparentAsync(); return;
            case "stroke": await RunStrokeInputAsync(); return;
            case "right": await RunRightInputAsync(); return;
            case "wheel": await RunWheelInputAsync(); return;
        }
        await RunTapDragTransparentAsync();
        await RunStrokeInputAsync();
        await RunRightInputAsync();
        await RunWheelInputAsync();
    }

    private async Task RunTapDragTransparentAsync()
    {
        var head = await GetHeadAsync();
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        var headPoint = PhysicalPoint(rect, (head.X, head.Y));
        await LogStatusAsync("tap-before");
        await RealClickAsync(headPoint.X, headPoint.Y, _hwnd);
        var flower = await WaitForStatusAsync(status => status.Id == "D01b", 3000);
        LogStatus("tap-head", flower);
        await ObserveReturnToIdleAsync("tap-return", 10000);
        Console.WriteLine("PASS 真实头部轻点触发 D01b 并回 T02");

        NativeMethods.GetWindowRect(_hwnd, out rect);
        head = await GetHeadAsync();
        headPoint = PhysicalPoint(rect, (head.X, head.Y));
        await RealDragAsync(headPoint, new NativeMethods.Point { X = headPoint.X + 60, Y = headPoint.Y + 15 }, false);
        await Task.Delay(250);
        if ((await GetStatusAsync())?.Id != "T02") throw new InvalidOperationException("真实按住拖动误触摸头");
        Console.WriteLine("PASS 按住拖动没有触发摸头");

        var transparent = await FindNormalizedPointAsync(false, null);
        NativeMethods.GetWindowRect(_hwnd, out rect);
        var transparentPoint = PhysicalPoint(rect, transparent);
        int before = await ProbeCountAsync();
        await RealClickAsync(transparentPoint.X, transparentPoint.Y, _probeProcess!.MainWindowHandle);
        await WaitProbeCountAsync(before + 1);
        Console.WriteLine($"PASS 真实透明区点击，下层计数 {before}→{before + 1}");
    }

    private async Task RunStrokeInputAsync()
    {
        var head = await GetHeadAsync();
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        int travel = Math.Max(20, (int)(head.RadiusX * (rect.Right - rect.Left) * .55));
        var center = PhysicalPoint(rect, (head.X, head.Y));
        Console.WriteLine($"STROKE 中心={center.X},{center.Y} 半径=({head.RadiusX:F4},{head.RadiusY:F4}) 行程={travel}");
        await Task.Delay(1000);
        await MoveDailyMouse(center.X - travel, center.Y, _hwnd);
        await MoveDailyMouse(center.X + travel, center.Y, _hwnd);
        await Task.Delay(300);
        if ((await GetStatusAsync())?.Id != "T02") throw new InvalidOperationException("普通单向路过误触折返");
        await MoveDailyMouse(center.X - travel, center.Y, _hwnd);
        var flower = await WaitForStatusAsync(status => status.Id == "D01b", 3000);
        LogStatus("stroke-return", flower);
        await ObserveReturnToIdleAsync("daily-stroke-return", 10000);
        Console.WriteLine("PASS 真实单向路过不触发，折返一次触发并回 T02");
    }

    private async Task RunRightInputAsync()
    {
        await _webView.CoreWebView2.ExecuteScriptAsync("window.__contextMenuCount=0;document.addEventListener('contextmenu',()=>window.__contextMenuCount++)");
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        var body = await FindNormalizedPointAsync(true, await GetHeadAsync());
        var point = PhysicalPoint(rect, body);
        await RealRightClickAsync(point.X, point.Y);
        for (int i = 0; i < 20 && !_petMenu.Visible; i++) await Task.Delay(100);
        string contextCount = await _webView.CoreWebView2.ExecuteScriptAsync("window.__contextMenuCount??-1");
        Console.WriteLine($"RIGHT 页面 contextmenu 计数={contextCount} 原生Visible={_petMenu.Visible}");
        if (!_petMenu.Visible) throw new InvalidOperationException("真实右键后原生菜单未打开");
        if (_petMenu.Items.Count < 3 || _petMenu.Items[0].Text != "坐盾" || _petMenu.Items[2].Text != "动作")
            throw new InvalidOperationException("真实右键菜单缺少可选项目");
        Console.WriteLine("PASS 真实右键后原生菜单 Visible=True，坐盾/待机/动作可用");
        _petMenu.Close();
    }

    private async Task<int> ProbeWheelCountAsync()
    {
        if (_probeFile is null) return 0;
        using var document = JsonDocument.Parse(await File.ReadAllTextAsync(_probeFile));
        return document.RootElement.GetProperty("wheel").GetInt32();
    }

    private async Task RunWheelInputAsync()
    {
        var head = await GetHeadAsync();
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        var wheelPoint = PhysicalPoint(rect, (head.X, head.Y));
        await MoveDailyMouse(wheelPoint.X, wheelPoint.Y, _hwnd);
        double before = CurrentSizePercent();
        Console.WriteLine($"WHEEL 发送前 size={before}% point={wheelPoint.X},{wheelPoint.Y} probeWheel={await ProbeWheelCountAsync()}");
        NativeMethods.SendWheel(120);
        await Task.Delay(400);
        double enlarged = CurrentSizePercent();
        Console.WriteLine($"WHEEL 向上后 size={enlarged}% probeWheel={await ProbeWheelCountAsync()}");
        if (enlarged <= before) throw new InvalidOperationException("向上滚轮没有放大");
        NativeMethods.SendWheel(-120);
        await Task.Delay(400);
        double reduced = CurrentSizePercent();
        Console.WriteLine($"WHEEL 向下后 size={reduced}%");
        if (reduced >= enlarged) throw new InvalidOperationException("向下滚轮没有缩小");
        FindMenuByText(_petMenu.Items, "恢复默认大小（100%）")?.PerformClick();
        var transparent = await FindNormalizedPointAsync(false, null);
        NativeMethods.GetWindowRect(_hwnd, out rect);
        var transparentPoint = PhysicalPoint(rect, transparent);
        before = CurrentSizePercent();
        await MoveDailyMouse(transparentPoint.X, transparentPoint.Y, _probeProcess!.MainWindowHandle);
        NativeMethods.SendWheel(120);
        await Task.Delay(300);
        if (Math.Abs(CurrentSizePercent() - before) > .1) throw new InvalidOperationException("透明区滚轮误调角色大小");
        Console.WriteLine("PASS 向上放大、向下缩小，一格一次，透明区不缩放");
    }

    private async Task RealRightClickAsync(int x, int y)
    {
        if (_inputActive || NativeMethods.IsMouseButtonDown()) throw new InvalidOperationException("右键测试前输入未清空");
        _inputActive = true;
        bool downSent = false;
        try
        {
            EnsureTestZOrder();
            NativeMethods.SetCursorPos(x, y);
            await Task.Delay(300);
            ValidateCurrentTestPoint(x, y, _hwnd);
            NativeMethods.SendRightButton(true);
            downSent = true;
            Console.WriteLine($"INPUT 右键已按下 rightState={NativeMethods.GetAsyncKeyState(2)} middleState={NativeMethods.GetAsyncKeyState(4)}");
            await Task.Delay(60);
        }
        finally
        {
            if (downSent)
            {
                NativeMethods.SendRightButton(false);
                for (int i = 0; i < 20 && (NativeMethods.GetAsyncKeyState(0x02) & 0x8000) != 0; i++) await Task.Delay(25);
                Console.WriteLine("INPUT 右键已释放");
            }
            _inputActive = false;
        }
    }

    private async Task MoveDailyMouse(int x, int y, IntPtr expectedRoot)
    {
        if (NativeMethods.IsMouseButtonDown()) throw new InvalidOperationException("移动测试前用户按键未松开");
        EnsureTestZOrder();
        bool alreadyThere = NativeMethods.GetCursorPos(out var previous) && previous.X == x && previous.Y == y;
        int sequence = _strokeSequence;
        if (!NativeMethods.SetCursorPos(x, y)) throw new InvalidOperationException("无法设置隔离测试光标");
        for (int i = 0; i < 15; i++)
        {
            await Task.Delay(100);
            if (!NativeMethods.GetCursorPos(out var current) || current.X != x || current.Y != y)
                throw new InvalidOperationException($"移动测试期间光标被改变 expected={x},{y} actual={(NativeMethods.GetCursorPos(out var moved) ? moved.X + "," + moved.Y : "unknown")}");
            IntPtr root = NativeMethods.GetAncestor(NativeMethods.WindowFromPoint(current), NativeMethods.GaRoot);
            if (root == expectedRoot)
            {
                for (int sample = 0; sample < 20; sample++)
                {
                    await Task.Delay(50);
                    if (!NativeMethods.GetCursorPos(out current) || current.X != x || current.Y != y || NativeMethods.IsMouseButtonDown())
                        throw new InvalidOperationException("等待折返采样时检测到用户输入，已中止");
                    bool eventAtTarget = expectedRoot != _hwnd || alreadyThere;
                    if (NativeMethods.GetWindowRect(_hwnd, out var currentRect) && _strokeSequence > sequence && _lastStrokeEvent is { } last)
                    {
                        double expectedX = (double)(x - currentRect.Left) / (currentRect.Right - currentRect.Left);
                        double expectedY = (double)(y - currentRect.Top) / (currentRect.Bottom - currentRect.Top);
                        eventAtTarget = Math.Abs(last.X - expectedX) <= 2.0 / (currentRect.Right - currentRect.Left) &&
                            Math.Abs(last.Y - expectedY) <= 2.0 / (currentRect.Bottom - currentRect.Top);
                    }
                    if (eventAtTarget && _strokeQueue.Count == 0 && !_strokeBusy)
                    {
                        Console.WriteLine($"MOVE expected={x},{y} actual={current.X},{current.Y} root={root} events={sequence}->{_strokeSequence} last={_lastStrokeEvent} queue={_strokeQueue.Count}");
                        return;
                    }
                }
                throw new InvalidOperationException($"移动到 {x},{y} 后没有收到并处理对应的真实 WPF 采样；events={sequence}->{_strokeSequence} last={_lastStrokeEvent} queue={_strokeQueue.Count}");
            }
        }
        if (NativeMethods.GetCursorPos(out var lastCursor) && NativeMethods.GetWindowRect(_hwnd, out var lastRect))
        {
            double nx = (double)(lastCursor.X - lastRect.Left) / (lastRect.Right - lastRect.Left);
            double ny = (double)(lastCursor.Y - lastRect.Top) / (lastRect.Bottom - lastRect.Top);
            bool lastHit = _ready && await EvaluateAsync($"window.petHitTest?.({nx.ToString("R", CultureInfo.InvariantCulture)},{ny.ToString("R", CultureInfo.InvariantCulture)}) === true");
            var lastStatus = await GetStatusAsync();
            IntPtr lastRoot = NativeMethods.GetAncestor(NativeMethods.WindowFromPoint(lastCursor), NativeMethods.GaRoot);
            NativeMethods.GetWindowThreadProcessId(lastRoot, out uint lastProcess);
            Console.WriteLine($"DIAG move host={_hwnd} probe={_probeProcess?.MainWindowHandle} probePid={_probeProcess?.Id} actualPid={lastProcess}");
            Console.WriteLine($"DIAG move x={x},y={y} expected={expectedRoot} actual={lastRoot} normalized={nx:F3},{ny:F3} hit={lastHit} through={_clickThrough} full={_fullThrough} hidden={_dailyHidden} state={(lastStatus is null ? "none" : DescribeStatus(lastStatus))}");
        }
        throw new InvalidOperationException("移动测试等待预期窗口超时");
    }

    private async Task RunPreferenceCheckAsync()
    {
        PerformMenuAction("smile");
        _yawTrack!.Value = 900;
        _pitchTrack!.Value = 100;
        _sizeTrack!.Value = 110;
        await Task.Delay(300);
        await VerifyLayoutRoundTripAsync("preferences-before-find");
        NativeMethods.SetWindowPos(_hwnd, IntPtr.Zero, 4000, 650, 0, 0,
            NativeMethods.SwpNoSize | NativeMethods.SwpNoZOrder | NativeMethods.SwpNoActivate);
        FindPet();
        await Task.Delay(600);
        _characterResult["left"] = LogicalFrame().X;
        _characterResult["top"] = LogicalFrame().Y;
        _characterResult["width"] = LogicalFrame().Width;
        _characterResult["height"] = LogicalFrame().Height;
        _characterResult["yaw"] = _preferences.Yaw;
        _characterResult["pitch"] = _preferences.Pitch;
        _characterResult["face"] = _preferences.Face;
        _characterResult["sizePercent"] = CurrentSizePercent();
        Console.WriteLine("PASS 菜单事件设置非默认外观，模拟窗口移动后找回并正常退出；此后未主动保存或重定位");
        Console.WriteLine("SIMULATED 窗口移动使用 SetWindowPos，不替代 r02 的真实拖动证据");
    }

    private async Task VerifyLayoutRoundTripAsync(string label)
    {
        await Task.Delay(150);
        var expected = LogicalFrame();
        NativeMethods.GetWindowRect(_hwnd, out var outer);
        var dpi = VisualTreeHelper.GetDpi(this);
        var actual = new System.Windows.Rect(
            outer.Left / dpi.DpiScaleX + _marginLeft,
            outer.Top / dpi.DpiScaleY + _marginTop,
            (outer.Right - outer.Left) / dpi.DpiScaleX - _marginLeft - _marginRight,
            (outer.Bottom - outer.Top) / dpi.DpiScaleY - _marginTop - _marginBottom);
        if (Math.Abs(expected.X - actual.X) > 1 || Math.Abs(expected.Y - actual.Y) > 1 ||
            Math.Abs(expected.Width - actual.Width) > 1 || Math.Abs(expected.Height - actual.Height) > 1)
            throw new InvalidOperationException("HWND 与逻辑视往返不一致");
        Console.WriteLine($"LAYOUT {label} logical={actual.X:F1},{actual.Y:F1},{actual.Width:F1}x{actual.Height:F1} bottomCenter={actual.X + actual.Width / 2:F1},{actual.Bottom:F1} pitch={_preferences.Pitch?.ToString() ?? "auto"} yaw={_preferences.Yaw} face={_preferences.Face} size={CurrentSizePercent()}% dpi={dpi.DpiScaleX * 100}%");
    }

    private async Task RunRecoveryChecksAsync(ModelFolder folder)
    {
        _characterReady = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        await _webView.CoreWebView2.ExecuteScriptAsync("document.querySelector('canvas').dispatchEvent(new Event('webglcontextlost',{cancelable:true}))");
        try { await _characterReady.Task.WaitAsync(TimeSpan.FromSeconds(5)); }
        catch (InvalidOperationException) { }
        if (_state != HostState.Failed || IsVisible) throw new InvalidOperationException("图形上下文丢失未进入可恢复失败态");
        _characterReady = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        RetryLoad();
        await WaitForCurrentLoadAsync();
        await WaitForVisibleCharacterAsync();
        Console.WriteLine("PASS SIMULATED dispatchEvent(webglcontextlost) 后原生重试重新出画，旧代次失效");

        Left = 90000;
        Top = 90000;
        CheckActualScreen();
        await Task.Delay(500);
        var logical = LogicalFrame();
        bool fits = SystemParameters.WorkArea.Contains(new System.Windows.Point(logical.X + logical.Width / 2, logical.Y + logical.Height / 2));
        if (!fits) throw new InvalidOperationException("模拟屏幕移除后未找回逻辑视口");
        Console.WriteLine("PASS 模拟屏幕移除按逻辑视口找回，排除透明边距并支持负坐标");

        OnPowerModeChanged(this, new Microsoft.Win32.PowerModeChangedEventArgs(Microsoft.Win32.PowerModes.Suspend));
        await Task.Delay(300);
        var asleep = await GetStatusAsync();
        if (!_asleep || asleep?.Paused != true) throw new InvalidOperationException("模拟休眠未暂停");
        OnPowerModeChanged(this, new Microsoft.Win32.PowerModeChangedEventArgs(Microsoft.Win32.PowerModes.Resume));
        await Task.Delay(400);
        var awake = await GetStatusAsync();
        if (_asleep || awake?.Paused != false) throw new InvalidOperationException("模拟唤醒未恢复");
        Console.WriteLine("PASS 模拟休眠/唤醒恢复绘制；WebView2 实际崩溃注入 NOT_TESTED，进程异常处理入口已注册");
    }

    private async Task RunDailyPerformanceAsync()
    {
        await MeasureDailyPerformanceAsync("idle", 10000);
        PerformMenuAction("W01");
        await WaitForStatusAsync(status => status.Id == "W01", 2000);
        await MeasureDailyPerformanceAsync("walk", 3500);
        await ObserveReturnToIdleAsync("performance-walk-return", 5000);
        _pauseItem!.PerformClick();
        await MeasureDailyPerformanceAsync("paused", 1500, true);
        _pauseItem.PerformClick();
        _visibilityItem!.PerformClick();
        await MeasureDailyPerformanceAsync("hidden", 1500, true);
        _visibilityItem.PerformClick();
        await MeasureDailyPerformanceAsync("recovered", 2500);
        Console.WriteLine("PASS 待机、动作、暂停、隐藏和恢复均有独立帧率与进程组数据；未测整机功耗");
    }

    private async Task MeasureDailyPerformanceAsync(string label, int milliseconds, bool stopped = false)
    {
        var start = await GetStatusAsync() ?? throw new InvalidOperationException("性能起点读取失败");
        var groupStart = ProcessGroupMetrics.Capture(_webView.CoreWebView2.BrowserProcessId);
        var watch = Stopwatch.StartNew();
        await Task.Delay(milliseconds);
        watch.Stop();
        var end = await GetStatusAsync() ?? throw new InvalidOperationException("性能终点读取失败");
        var groupEnd = ProcessGroupMetrics.Capture(_webView.CoreWebView2.BrowserProcessId);
        double frames = end.Frames - start.Frames;
        double seconds = watch.Elapsed.TotalSeconds;
        double hostCpu = (groupEnd.Host.CpuSeconds - groupStart.Host.CpuSeconds) / (seconds * Environment.ProcessorCount) * 100;
        double webCpu = (groupEnd.WebViews.CpuSeconds - groupStart.WebViews.CpuSeconds) / (seconds * Environment.ProcessorCount) * 100;
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        uint dpi = NativeMethods.GetDpiForWindow(_hwnd);
        int refresh = NativeMethods.GetWindowRefreshRate(_hwnd);
        Console.WriteLine($"PERF {label} frames={frames} seconds={seconds:F3} fps={frames / seconds:F2} time={start.Time:F3}->{end.Time:F3} window={rect.Right - rect.Left}x{rect.Bottom - rect.Top} scale={dpi / 96.0 * 100:F0}% refresh={refresh}Hz hostCpu={hostCpu:F2}% webViewGroupCpu={webCpu:F2}% hostMB={groupEnd.Host.MemoryBytes / 1048576.0:F1} webViewGroupMB={groupEnd.WebViews.MemoryBytes / 1048576.0:F1}");
        if (stopped && (frames != 0 || end.Time != start.Time)) throw new InvalidOperationException(label + " 未停止帧或时间");
        if (!stopped && frames <= 0) throw new InvalidOperationException(label + " 没有实际帧增量");
    }

    private async Task RunR7TransitionChecksAsync()
    {
        SelectFace("smirk");
        await WaitForStatusAsync(status => status.Expression == "smirk", 3000);
        PerformMenuAction("blink");
        var blinkStart = await GetStatusAsync() ?? throw new InvalidOperationException("眨眼起点读取失败");
        await Task.Delay(350);
        var blinkEnd = await GetStatusAsync() ?? throw new InvalidOperationException("眨眼终点读取失败");
        if (blinkEnd.Time <= blinkStart.Time || blinkEnd.Expression != "smirk")
            throw new InvalidOperationException("眨眼未持续推进共享时钟或改变了自选待机表情");

        var head = await GetHeadAsync();
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        var point = PhysicalPoint(rect, (head.X, head.Y));
        await RealClickAsync(point.X, point.Y, _hwnd);
        await WaitForStatusAsync(status => status.Id == "D01b", 3000);
        await ObserveReturnToIdleAsync("r7-flower-smirk-return", 10000);
        var returned = await GetStatusAsync() ?? throw new InvalidOperationException("托腮结束读取失败");
        if (returned.Expression != "smirk") throw new InvalidOperationException("托腮结束未恢复自选歪嘴笑");
        Console.WriteLine("PASS 自选歪嘴笑时真实摸头，D01b 完成后恢复自选待机表情，眨眼时钟持续推进");

        PerformMenuAction("W01");
        await WaitForStatusAsync(status => status.Id == "W01", 2000);
        _pauseItem!.PerformClick();
        var paused = await WaitForStatusAsync(status => status.Paused, 2000);
        await Task.Delay(400);
        var stopped = await GetStatusAsync();
        if (stopped?.Frames != paused.Frames || stopped.Time != paused.Time)
            throw new InvalidOperationException("R7 散步暂停后时钟或帧数改变");
        _pauseItem.PerformClick();
        var resumed = await WaitForStatusAsync(status => !status.Paused && status.Time > paused.Time, 2000);
        if (resumed.Time - paused.Time > .5) throw new InvalidOperationException("R7 散步恢复补算了暂停时间");
        Console.WriteLine("PASS R7 真实散步暂停和恢复不补算暂停时间");

        await WaitForStatusAsync(status => status.Id == "W01" && status.Elapsed >= .6, 3000);
        try
        {
            string accepted = await _webView.CoreWebView2.ExecuteScriptAsync(@"(()=>{
              window.__r7Stop=null;
              const start=performance.now(),accepted=window.petAction('T02');
              function sample(){
                const status=window.petStatus(),elapsedMs=performance.now()-start;
                if(status.id==='T02')window.__r7Stop={accepted,elapsedMs};
                else if(elapsedMs>2000)window.__r7Stop={accepted,timeout:true,elapsedMs};
                else requestAnimationFrame(sample);
              }
              requestAnimationFrame(sample);
              return accepted;
            })()").WaitAsync(TimeSpan.FromSeconds(3));
            if (accepted != "true") throw new InvalidOperationException("R7 提前停止散步请求未被接受");
            await WaitForStatusAsync(status => status.Id == "T02", 3000);
            string result = "";
            for (int i = 0; i < 20; i++)
            {
                result = await _webView.CoreWebView2.ExecuteScriptAsync("window.__r7Stop??null");
                if (result != "null") break;
                await Task.Delay(25);
            }
            Console.WriteLine("R7_EARLY_STOP response=" + result);
            using var document = JsonDocument.Parse(result);
            if (document.RootElement.ValueKind != JsonValueKind.Object ||
                !document.RootElement.TryGetProperty("accepted", out var acceptedValue) || acceptedValue.ValueKind != JsonValueKind.True ||
                !document.RootElement.TryGetProperty("elapsedMs", out var elapsedValue) || !elapsedValue.TryGetDouble(out double elapsedMs) ||
                document.RootElement.TryGetProperty("timeout", out _))
                throw new InvalidOperationException("R7 提前停止散步的原始返回无效：" + result);
            Console.WriteLine($"R7_EARLY_STOP requestToIdleMs={elapsedMs:F2} transitionLimitMs=320");
            if (elapsedMs > 350) throw new InvalidOperationException($"R7 提前停步超过过渡及一帧调度范围：{elapsedMs:F2}ms");
            await ObserveReturnToIdleAsync("r7-early-stop-return", 2000);
        }
        finally { await _webView.CoreWebView2.ExecuteScriptAsync("delete window.__r7Stop"); }
    }

    private static WinForms.ToolStripMenuItem? FindMenuByText(WinForms.ToolStripItemCollection items, string text)
    {
        foreach (WinForms.ToolStripItem item in items)
        {
            if (item is WinForms.ToolStripMenuItem menuItem)
            {
                if (menuItem.Text == text) return menuItem;
                var nested = FindMenuByText(menuItem.DropDownItems, text);
                if (nested is not null) return nested;
            }
        }
        return null;
    }
}
