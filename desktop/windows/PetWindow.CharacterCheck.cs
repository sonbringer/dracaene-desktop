using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using System.Windows;
using WinForms = System.Windows.Forms;

namespace WanzhouPet;

internal sealed partial class PetWindow
{
    private readonly Dictionary<string, int> _assetBytes = new(StringComparer.Ordinal);
    private readonly Dictionary<string, object?> _characterResult = new();
    private int _strokeSequence;
    private (double X, double Y)? _lastStrokeEvent;


    private void RecordAssetRead(string name, int byteCount)
    {
        if (_characterCheck || _restartCheck) _assetBytes[name] = byteCount;
    }

    private async Task RunCharacterCheckAsync()
    {
        try
        {
            Console.OutputEncoding = new System.Text.UTF8Encoding(false);
            Console.WriteLine($"START character-check run={_runId}");
            if (_restartCheck)
            {
                _characterResult["restartedWithoutModel"] = _modelArgument is null;
                _characterResult["left"] = _preferences.Left;
                _characterResult["top"] = _preferences.Top;
                _characterResult["width"] = _preferences.Width;
                _characterResult["height"] = _preferences.Height;
                _characterResult["yaw"] = _preferences.Yaw;
                _characterResult["pitch"] = _preferences.Pitch;
                _characterResult["face"] = _preferences.Face;
                _characterResult["sizePercent"] = CurrentSizePercent();
                Console.WriteLine($"RESTART_READ 配置 {_preferences.Left},{_preferences.Top},{_preferences.Width},{_preferences.Height}；窗口 {Left},{Top},{Width},{Height}");
                if (_preferences.Left is null || _preferences.Top is null || _preferences.Width is null || _preferences.Height is null ||
                    Math.Abs(Left - _preferences.Left.Value) > 1 || Math.Abs(Top - _preferences.Top.Value) > 1)
                    throw new InvalidOperationException("重启读取的已保存位置未在写入前应用");
                Console.WriteLine($"RESTART_READ 位置 {_preferences.Left:F1},{_preferences.Top:F1}，尺寸 {_preferences.Width:F1}x{_preferences.Height:F1}");
            }
            string? path = _modelArgument ?? _preferences.ModelDirectory;
            if (path is null) throw new InvalidOperationException("角色测试需要已验证的原版目录");
            var folder = ModelFolder.Open(path);
            if (!_restartCheck)
                Console.WriteLine("NOTICE 请暂时不要操作鼠标；角色输入只允许进入本次隔离测试窗口");
            await StartClickProbeAsync();
            Show();
            if (_restartCheck) PositionProbeUnderHost();
            else PositionHostOverProbe();
            IntPtr previousFocus = NativeMethods.GetForegroundWindow();
            PetStatus initial;
            if (_pendingFolder is not null)
            {
                var pending = _pendingFolder;
                _characterReady = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                LoadModel(pending);
                initial = await WaitForCurrentLoadAsync();
                Console.WriteLine("PASS WebView2 初始化前的目录排队已在初始化后实际加载");
            }
            else initial = await LoadAndWaitAsync(folder);
            if (_restartCheck)
            {
                VerifyRestartStatus(initial);
                PositionProbeUnderHost();
                await Task.Delay(200);
                await WaitForVisibleCharacterAsync();
                if (NativeMethods.GetForegroundWindow() != previousFocus)
                    throw new InvalidOperationException("重启后的角色窗口改变了前台焦点");
                LogAssetTransfers();
                Console.WriteLine($"PASS 无参数重启先读位置并完成实际出画，位置 {_preferences.Left:F1},{_preferences.Top:F1}，尺寸 {_preferences.Width:F1}x{_preferences.Height:F1}");
                FinishHostCheck(true, "真实角色无参数重启、实际画面与默认待机");
                return;
            }

            VerifyDefaultStatus(initial);
            await WaitForVisibleCharacterAsync();
            if (NativeMethods.GetForegroundWindow() != previousFocus)
                throw new InvalidOperationException("角色窗口在载入时改变了前台焦点");
            Console.WriteLine("PASS 角色首帧已绘制且未抢占测试下层窗口的前台焦点");
            LogAssetTransfers();
            if (_dailyCheck)
            {
                await RunDailyChecksAsync(folder);
                FinishHostCheck(true, "日用外观、配置、托盘和性能测试完成");
                return;
            }
            if (_directDragCheck)
            {
                await RunDirectDragOnlyAsync();
                FinishHostCheck(true, "真实角色直接拖动后正常退出");
                return;
            }
            if (_menuOnlyCheck)
            {
                await RunActionChecksAsync();
                await RunFrameRateCheckAsync();
                FinishHostCheck(true, "固定菜单事件与真实角色帧率测试完成");
                return;
            }
            if (_findOnlyCheck)
            {
                await RunFinalFindForRestartAsync();
                FinishHostCheck(true, "真实角色找回、正常退出位置测试完成");
                return;
            }
            await RunLifecycleChecksAsync(folder);
            await RunInputChecksAsync();
            await RunActionChecksAsync();
            await RunDpiChecksAsync();
            await RunFrameRateCheckAsync();
            await RunFinalFindForRestartAsync();
            FinishHostCheck(true, "真实角色素材、输入、动作、DPI、帧率与找回位置测试完成");
        }
        catch (Exception error) { FinishHostCheck(false, error.Message); }
    }

    private async Task<PetStatus> LoadAndWaitAsync(ModelFolder folder)
    {
        _characterReady?.TrySetCanceled();
        _characterReady = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        LoadModel(folder);
        await _characterReady.Task.WaitAsync(TimeSpan.FromSeconds(40));
        return await GetStatusAsync() ?? throw new InvalidOperationException("无法读取角色状态");
    }

    private async Task<PetStatus> WaitForCurrentLoadAsync()
    {
        if (_characterReady is null) throw new InvalidOperationException("没有正在载入的角色");
        await _characterReady.Task.WaitAsync(TimeSpan.FromSeconds(40));
        return await GetStatusAsync() ?? throw new InvalidOperationException("无法读取角色状态");
    }

    private static void VerifyDefaultStatus(PetStatus status)
    {
        if (status.Frames <= 0 || status.Id != "T02" || status.Pitch != 20 || status.Yaw != 0 || status.Paused)
            throw new InvalidOperationException("首帧或默认 T02、正面、20° 俯角不符合要求");
    }

    private void VerifyRestartStatus(PetStatus status)
    {
        double pitch = _preferences.Pitch ?? 20;
        if (status.Frames <= 0 || status.Id != "T02" || status.Paused || status.Pitch != pitch ||
            status.Yaw != _preferences.Yaw || status.Expression != _preferences.Face)
            throw new InvalidOperationException("重启没有恢复待机动作或已保存外观");
    }

    private void LogAssetTransfers()
    {
        var expected = new HashSet<string>(StringComparer.Ordinal)
        {
            "德蕾琪娜.pmx", "武器.pmx", "tex/颜.png", "tex/体.png", "tex/肌+.png", "tex/发+.png", "tex/体2.png", "tex/武器.png"
        };
        if (_assetBytes.Count != 8 || !_assetBytes.Keys.All(expected.Contains)) throw new InvalidOperationException("实际素材请求不是预期的八个文件");
        if (_assetBytes["德蕾琪娜.pmx"] != 3620704 || _assetBytes["武器.pmx"] != 174597 || _assetBytes["tex/体2.png"] != 2854655)
            throw new InvalidOperationException("实际素材字节数与已验证原版不符");
        foreach (var entry in _assetBytes.OrderBy(entry => entry.Key, StringComparer.Ordinal))
            Console.WriteLine($"ASSET {entry.Key} bytes={entry.Value}");
        Console.WriteLine("PASS 八个真实桥请求返回原字节，最大贴图 tex/体2.png 已解码并参与首帧绘制");
    }

    private async Task WaitForVisibleCharacterAsync()
    {
        var watch = Stopwatch.StartNew();
        while (watch.ElapsedMilliseconds < 8000)
        {
            using var bitmap = CaptureWindowBitmap();
            int nonWhite = 0;
            for (int y = Math.Min(60, bitmap.Height - 1); y < bitmap.Height; y += 2)
                for (int x = 0; x < bitmap.Width; x += 2)
                {
                    var pixel = bitmap.GetPixel(x, y);
                    if (pixel.R < 225 || pixel.G < 225 || pixel.B < 225) nonWhite++;
                }
            if (nonWhite > 5000)
            {
                Console.WriteLine($"PASS 屏幕实际位图已呈现角色，有效采样像素={nonWhite}");
                if (_resultFile is not null) bitmap.Save(_resultFile + (_restartCheck ? ".png" : ".idle.png"), System.Drawing.Imaging.ImageFormat.Png);
                return;
            }
            await Task.Delay(100);
        }
        throw new InvalidOperationException("petStatus 有帧但屏幕位图未实际呈现角色");
    }

    private async Task RunLifecycleChecksAsync(ModelFolder folder)
    {
        Task<PetStatus> first = LoadAndWaitAsync(folder);
        await Task.Delay(100);
        Task<PetStatus> second = LoadAndWaitAsync(folder);
        try { await first; throw new InvalidOperationException("快速重选的旧载入未被取消"); }
        catch (OperationCanceledException) { }
        await second;
        Console.WriteLine("PASS 冷启动连续快速重选，仅最新代次就绪");

        string? savedPath = _preferences.ModelDirectory;
        int expired = _generation;
        Fail("测试注入超时，验证旧 ready 失效");
        using (var document = JsonDocument.Parse("{\"ready\":true,\"controls\":{}}"))
            OnNotification(expired, document.RootElement.Clone());
        if (_ready || IsVisible || _preferences.ModelDirectory != savedPath)
            throw new InvalidOperationException("失败代次的迟到 ready 被接受");
        Console.WriteLine("PASS 失败后旧 ready 被拒绝，未覆盖上次成功路径或重新显示窗口");
        _characterReady = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        RetryLoad();
        await WaitForCurrentLoadAsync();
        Console.WriteLine("PASS 原生重试恢复真实角色");

        string malformed = $"window.chrome.webview.postMessage({{bridge:'wanzhou-input',generation:{_generation},input:'down'}})";
        await _webView.CoreWebView2.ExecuteScriptAsync(malformed);
        await Task.Delay(100);
        if (!_ready) throw new InvalidOperationException("缺字段消息使宿主退出");
        Console.WriteLine("PASS 缺字段的实际 WebView2 消息被拒绝，宿主保持运行");

        string empty = Path.Combine(Path.GetTempPath(), "wanzhou-empty-" + _runId);
        Directory.CreateDirectory(empty);
        try
        {
            try { ModelFolder.Open(empty); throw new InvalidOperationException("错误目录被接受"); }
            catch (InvalidDataException) { }
        }
        finally { Directory.Delete(empty); }
        await LoadAndWaitAsync(folder);
        Console.WriteLine("PASS 错误目录校验后连续重选并恢复真实角色");
    }

    private async Task RunInputChecksAsync()
    {
        if (_probeProcess is null) throw new InvalidOperationException("角色测试缺少下层窗口");
        IntPtr probe = _probeProcess.MainWindowHandle;
        var head = await GetHeadAsync();
        var transparent = await FindNormalizedPointAsync(false, null);
        var body = await FindNormalizedPointAsync(true, head);
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        var transparentPoint = PhysicalPoint(rect, transparent);
        var bodyPoint = PhysicalPoint(rect, body);
        var headPoint = PhysicalPoint(rect, (head.X, head.Y));
        if (CapturePixel(transparentPoint.X, transparentPoint.Y).R < 245)
            throw new InvalidOperationException("角色透明区没有显示下层白色");
        Console.WriteLine($"INFO 角色坐标 transparent={transparent.X:F4},{transparent.Y:F4} body={body.X:F4},{body.Y:F4} head={head.X:F4},{head.Y:F4}");

        await RealClickAsync(transparentPoint.X, transparentPoint.Y, probe);
        await Task.Delay(200);
        if (await ProbeCountAsync() != 1) throw new InvalidOperationException("角色透明区点击未到达下层");
        await RealClickAsync(bodyPoint.X, bodyPoint.Y, _hwnd);
        await Task.Delay(200);
        var bodyStatus = await GetStatusAsync();
        if (await ProbeCountAsync() != 1 || bodyStatus?.Id != "T02")
            throw new InvalidOperationException("角色身体点击误穿透或误触摸头");
        if (NativeMethods.GetForegroundWindow() != probe) throw new InvalidOperationException("真实身体点击抢占了前台焦点");
        Console.WriteLine("PASS 真实角色透明区下层计数 1，身体点击下层保持 1 且不触发摸头、不抢焦点");

        var beforeQuick = await GetStatusAsync();
        await RealDragAsync(headPoint, new NativeMethods.Point { X = headPoint.X + 50, Y = headPoint.Y }, true);
        await Task.Delay(250);
        var afterQuick = await GetStatusAsync();
        if (afterQuick?.Id != "T02" || afterQuick.Frames <= beforeQuick!.Frames)
            throw new InvalidOperationException("短拖动最终位移被误判为摸头");
        Console.WriteLine("PASS 快速短拖动使用松手最终位移，未触发 D01b");

        NativeMethods.GetWindowRect(_hwnd, out rect);
        head = await GetHeadAsync();
        headPoint = PhysicalPoint(rect, (head.X, head.Y));
        var outside = new NativeMethods.Point { X = rect.Right + 70, Y = headPoint.Y + 30 };
        var beforeDrag = await GetStatusAsync();
        await RealDragAsync(headPoint, outside, false);
        await Task.Delay(250);
        NativeMethods.GetWindowRect(_hwnd, out var draggedRect);
        var afterDrag = await GetStatusAsync();
        if (draggedRect.Left <= rect.Left || afterDrag?.Id != "T02" || await ProbeCountAsync() != 1)
            throw new InvalidOperationException("拖出原窗口松手、位置移动或摸头互斥失败");
        Console.WriteLine($"PASS 拖出原窗口后松手，窗口左缘 {rect.Left}→{draggedRect.Left}，状态保持 T02，下层计数 1");
        WindowState = System.Windows.WindowState.Minimized;
        await Task.Delay(100);
        FindPet();
        await Task.Delay(200);
        var work = SystemParameters.WorkArea;
        if (WindowState != System.Windows.WindowState.Normal || !IsVisible || Math.Abs(Top - (work.Bottom - Height - 100)) > 2)
            throw new InvalidOperationException("最小化找回或主屏右下初始位置错误");
        Console.WriteLine("PASS 最小化找回恢复正常窗口，主屏右下留 72、底部留 100 逻辑点");
        PositionHostOverProbe();
        await Task.Delay(400);

        NativeMethods.GetWindowRect(_hwnd, out rect);
        head = await GetHeadAsync();
        headPoint = PhysicalPoint(rect, (head.X, head.Y));
        await LogStatusAsync("head-before");
        await RealClickAsync(headPoint.X, headPoint.Y, _hwnd);
        var flower = await WaitForStatusAsync(status => status.Id == "D01b", 3000);
        LogStatus("head-action", flower);
        await ObserveReturnToIdleAsync("head-return", 10000);
        Console.WriteLine("PASS 真实鼠标轻点头部完成 T02 → D01b → T02");
    }

    private async Task RunActionChecksAsync()
    {
        if (_petMenu.Items.Count < 3 || _petMenu.Items[0].Text != "坐盾" || _petMenu.Items[1].Text != "回到待机" ||
            _petMenu.Items[2].Text != "动作" || ((WinForms.ToolStripMenuItem)_petMenu.Items[2]).DropDownItems.Count != 5)
            throw new InvalidOperationException("原生右键菜单结构不符合坐盾、待机、动作子菜单");
        Console.WriteLine("PASS 右键菜单前两项固定，动作子菜单含共享 controls.items 五项");

        PerformMenuAction("S04");
        var seated = await WaitForStatusAsync(status => status.Id == "S04" && status.Holding && status.Elapsed >= 2.70, 7000);
        LogStatus("seat-landed", seated);
        if (_shortcutItem?.Text != "坐盾" || _shortcutItem.ToolTipText != "起身收盾")
            throw new InvalidOperationException("坐盾保持中固定标题或提示错误");
        bool wrapped = false;
        var watch = Stopwatch.StartNew();
        PetStatus previous = seated;
        while (watch.ElapsedMilliseconds < 4400)
        {
            await Task.Delay(100);
            var current = await GetStatusAsync() ?? throw new InvalidOperationException("坐盾状态读取失败");
            if (current.Id != "S04" || !current.Holding) throw new InvalidOperationException("坐盾未能保持");
            if (previous.Elapsed > 6.5 && current.Elapsed < 3.0) wrapped = true;
            previous = current;
        }
        LogStatus("seat-after-loop", previous);
        if (!wrapped) throw new InvalidOperationException("坐盾未实际经过完整 4 秒循环");
        Console.WriteLine("PASS S04 已落座（elapsed≥2.70）并保持完整 4 秒循环");
        if (_resultFile is not null) CaptureWindow(_resultFile + ".seat.png");

        if (_shortcutItem?.Text != "坐盾") throw new InvalidOperationException("收盾前菜单标题被改变");
        PerformMenuAction("S04");
        await ObserveReturnToIdleAsync("seat-release", 15000);
        if (_shortcutItem?.Text != "坐盾") throw new InvalidOperationException("收盾后菜单标题被改变");
        Console.WriteLine("PASS 再次 PerformClick 同一坐盾项后起身收盾并回 T02，标题始终固定");

        PerformMenuAction("S04");
        await WaitForStatusAsync(status => status.Id == "S04" && status.Holding && status.Elapsed >= 2.70, 7000);
        PerformMenuAction("W01");
        var walking = await WaitForStatusAsync(status => status.Id == "W01", 15000);
        LogStatus("seat-to-walk", walking);
        await ObserveReturnToIdleAsync("walk-return", 10000);
        if (_shortcutItem?.Text != "坐盾" || _petMenu.Items[1].Text != "回到待机" || _petMenu.Items[2].Text != "动作")
            throw new InvalidOperationException("散步或回待机后固定菜单标题错误");
        Console.WriteLine("PASS 菜单事件触发坐盾改散步，结束回 T02，前三项标题始终固定");
    }

    private void PerformMenuAction(string id)
    {
        var item = FindMenuItem(_petMenu.Items, id) ?? throw new InvalidOperationException("找不到菜单动作 " + id);
        Console.WriteLine($"MENU PerformClick id={id} title={item.Text}");
        item.PerformClick();
    }

    private static WinForms.ToolStripMenuItem? FindMenuItem(WinForms.ToolStripItemCollection items, string id)
    {
        foreach (WinForms.ToolStripItem item in items)
        {
            if (item is WinForms.ToolStripMenuItem menuItem)
            {
                if (menuItem.Tag as string == id) return menuItem;
                var nested = FindMenuItem(menuItem.DropDownItems, id);
                if (nested is not null) return nested;
            }
        }
        return null;
    }

    private async Task RunDirectDragOnlyAsync()
    {
        await _webView.CoreWebView2.ExecuteScriptAsync("window.__testPointerDowns=0;document.addEventListener('pointerdown',()=>window.__testPointerDowns++)");
        NativeMethods.GetWindowRect(_hwnd, out var before);
        var head = await GetHeadAsync();
        var body = await FindNormalizedPointAsync(true, head);
        var start = PhysicalPoint(before, body);
        var end = new NativeMethods.Point { X = start.X + 70, Y = start.Y + 20 };
        await RealDragAsync(start, end, false);
        await Task.Delay(200);
        NativeMethods.GetWindowRect(_hwnd, out var after);
        if (after.Left == before.Left && after.Top == before.Top) throw new InvalidOperationException("直接拖动没有移动角色");
        _characterResult["left"] = LogicalFrame().X;
        _characterResult["top"] = LogicalFrame().Y;
        _characterResult["width"] = LogicalFrame().Width;
        _characterResult["height"] = LogicalFrame().Height;
        Console.WriteLine($"PASS 直接拖动后正常退出，窗口 {before.Left},{before.Top}→{after.Left},{after.Top}，未调用找回");
    }

    private async Task RunFinalFindForRestartAsync()
    {
        await _webView.CoreWebView2.ExecuteScriptAsync("window.__testPointerDowns=0;document.addEventListener('pointerdown',()=>window.__testPointerDowns++)");
        NativeMethods.GetWindowRect(_hwnd, out var before);
        var head = await GetHeadAsync();
        var body = await FindNormalizedPointAsync(true, head);
        var start = PhysicalPoint(before, body);
        var end = new NativeMethods.Point { X = start.X + 80, Y = start.Y + 20 };
        await RealDragAsync(start, end, false);
        await Task.Delay(150);
        NativeMethods.GetWindowRect(_hwnd, out var displaced);
        SelectFace("smile");
        SetYaw(90);
        SetPitch(10);
        ResizeToPercent(110);
        FindPet();
        await Task.Delay(600);
        var area = SystemParameters.WorkArea;
        var homeFrame = LogicalFrame();
        double right = area.Right - homeFrame.Right;
        double bottom = area.Bottom - homeFrame.Bottom;
        if (WindowState != System.Windows.WindowState.Normal || !IsVisible || Math.Abs(right - 72) > 1 || Math.Abs(bottom - 100) > 1)
            throw new InvalidOperationException("找回后的实际边距或窗口状态错误");
        _characterResult["left"] = LogicalFrame().X;
        _characterResult["top"] = LogicalFrame().Y;
        _characterResult["width"] = LogicalFrame().Width;
        _characterResult["height"] = LogicalFrame().Height;
        _characterResult["yaw"] = _preferences.Yaw;
        _characterResult["pitch"] = _preferences.Pitch;
        _characterResult["face"] = _preferences.Face;
        _characterResult["sizePercent"] = CurrentSizePercent();
        Console.WriteLine($"PASS 拖动到异处 {displaced.Left},{displaced.Top} → 找回 {homeFrame.X:F1},{homeFrame.Y:F1} → 正常退出；右边距 {right:F1}、下边距 {bottom:F1}；此后未主动保存或重定位");
    }

    private async Task RunDpiChecksAsync()
    {
        if (_probeProcess is null) return;
        var scales = new HashSet<uint>();
        foreach (var screen in WinForms.Screen.AllScreens)
        {
            var area = screen.WorkingArea;
            NativeMethods.SetWindowPos(_probeProcess.MainWindowHandle, new IntPtr(-1), area.Left + 30, area.Top + 30,
                Math.Min(1000, area.Width - 60), Math.Min(1000, area.Height - 60), NativeMethods.SwpNoActivate);
            NativeMethods.SetForegroundWindow(_probeProcess.MainWindowHandle);
            PositionHostOverProbe();
            await Task.Delay(400);
            uint dpi = NativeMethods.GetDpiForWindow(_hwnd);
            scales.Add(dpi);
            Console.WriteLine($"INFO DPI 实机窗口缩放 {dpi / 96.0 * 100:F0}%");
            if (scales.Count < 2 && dpi == scales.First()) continue;
            var head = await GetHeadAsync();
            var transparent = await FindNormalizedPointAsync(false, null);
            NativeMethods.GetWindowRect(_hwnd, out var rect);
            var transparentPoint = PhysicalPoint(rect, transparent);
            int before = await ProbeCountAsync();
            await RealClickAsync(transparentPoint.X, transparentPoint.Y, _probeProcess.MainWindowHandle);
            await Task.Delay(200);
            if (await ProbeCountAsync() != before + 1) throw new InvalidOperationException("第二缩放下角色透明区点击失败");
            Console.WriteLine($"PASS {dpi / 96.0 * 100:F0}% 缩放下真实角色透明区坐标与下层计数");
        }
        if (scales.Count < 2) Console.WriteLine("NOT_TESTED 本机两块显示器报告相同缩放，未修改用户显示设置");
    }

    private async Task RunFrameRateCheckAsync()
    {
        PerformMenuAction("T02");
        await Task.Delay(800);
        var start = await GetStatusAsync() ?? throw new InvalidOperationException("帧率起点读取失败");
        using var process = Process.GetCurrentProcess();
        var cpuStart = process.TotalProcessorTime;
        var watch = Stopwatch.StartNew();
        await Task.Delay(10000);
        watch.Stop();
        var end = await GetStatusAsync() ?? throw new InvalidOperationException("帧率终点读取失败");
        var cpuEnd = process.TotalProcessorTime;
        double fps = (end.Frames - start.Frames) / watch.Elapsed.TotalSeconds;
        double cpu = (cpuEnd - cpuStart).TotalSeconds / (watch.Elapsed.TotalSeconds * Environment.ProcessorCount) * 100;
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        uint dpi = NativeMethods.GetDpiForWindow(_hwnd);
        int refresh = NativeMethods.GetWindowRefreshRate(_hwnd);
        string result = $"FPS frames={start.Frames}->{end.Frames} seconds={watch.Elapsed.TotalSeconds:F3} actual={fps:F2} window={rect.Right - rect.Left}x{rect.Bottom - rect.Top} scale={dpi / 96.0 * 100:F0}% refresh={refresh}Hz processCpu={cpu:F2}%";
        Console.WriteLine(result);
        Console.WriteLine($"STATUS fps-start {DescribeStatus(start)}");
        Console.WriteLine($"STATUS fps-end {DescribeStatus(end)}");
        _characterResult["fps"] = Math.Round(fps, 2);
        if (end.Frames <= start.Frames || end.Id != "T02" || end.Paused || !IsVisible) throw new InvalidOperationException("可见待机帧率测试无效");
    }

    private async Task<RealHead> GetHeadAsync()
    {
        string json = await _webView.CoreWebView2.ExecuteScriptAsync("window.petHead?.()");
        var value = JsonSerializer.Deserialize<HeadRegion>(json) ?? throw new InvalidOperationException("头部投影为空");
        return new RealHead(value.X, value.Y, value.RadiusX, value.RadiusY);
    }

    private async Task<(double X, double Y)> FindNormalizedPointAsync(bool hit, RealHead? head)
    {
        var candidates = new List<(double X, double Y)>();
        if (!hit) candidates.AddRange(new[] { (.03, .04), (.05, .5), (.92, .08), (.05, .9), (.9, .9) });
        else
            for (double y = .35; y <= .85; y += .1)
                for (double x = .15; x <= .85; x += .1) candidates.Add((x, y));
        foreach (var point in candidates)
        {
            if (head is not null)
            {
                double dx = (point.X - head.X) / head.RadiusX, dy = (point.Y - head.Y) / head.RadiusY;
                if (dx * dx + dy * dy <= 1.3) continue;
            }
            string script = string.Format(CultureInfo.InvariantCulture, "window.petHitTest?.({0},{1}) === true", point.X, point.Y);
            if (await EvaluateAsync(script) == hit) return point;
        }
        throw new InvalidOperationException("找不到所需的真实角色轮廓测试点");
    }

    private static NativeMethods.Point PhysicalPoint(NativeMethods.Rect rect, (double X, double Y) point) => new()
    {
        X = rect.Left + (int)Math.Round(point.X * (rect.Right - rect.Left)),
        Y = rect.Top + (int)Math.Round(point.Y * (rect.Bottom - rect.Top))
    };

    private async Task RealDragAsync(NativeMethods.Point start, NativeMethods.Point end, bool quick)
    {
        if (_inputActive) throw new InvalidOperationException("已有测试输入正在执行");
        _inputActive = true;
        bool downSent = false;
        try
        {
            if (NativeMethods.IsMouseButtonDown()) throw new InvalidOperationException("拖动前用户按键尚未松开，未移动光标");
            EnsureTestZOrder();
            NativeMethods.SetCursorPos(start.X, start.Y);
            await Task.Delay(300, _testInputCancellation.Token);
            ValidateCurrentTestPoint(start.X, start.Y, _hwnd);
            NativeMethods.SendLeftButton(true);
            downSent = true;
            for (int i = 0; i < 30 && !_pressed; i++) await Task.Delay(30, _testInputCancellation.Token);
            if (!_pressed)
            {
                string count = await _webView.CoreWebView2.ExecuteScriptAsync("window.__testPointerDowns??-1");
                var status = await GetStatusAsync();
                Console.WriteLine($"DIAG drag pageDown={count} left={NativeMethods.IsLeftButtonDown()} ready={_ready} state={(status is null ? "none" : DescribeStatus(status))}");
                throw new InvalidOperationException("页面按下事件未到达宿主");
            }
            if (!quick)
            {
                for (int step = 1; step <= 4; step++)
                {
                    int x = start.X + (end.X - start.X) * step / 4;
                    int y = start.Y + (end.Y - start.Y) * step / 4;
                    NativeMethods.SetCursorPos(x, y);
                    await Task.Delay(45, _testInputCancellation.Token);
                    ValidateDragPoint(x, y);
                }
                await Task.Delay(100, _testInputCancellation.Token);
            }
            else
            {
                NativeMethods.SetCursorPos(end.X, end.Y);
            }
            if (!NativeMethods.GetCursorPos(out var current) || current.X != end.X || current.Y != end.Y)
                throw new InvalidOperationException("拖动最终位置被用户操作改变");
        }
        finally
        {
            if (downSent)
            {
                NativeMethods.SendLeftButton(false);
                for (int i = 0; i < 20 && NativeMethods.IsLeftButtonDown(); i++) await Task.Delay(25);
            }
            _inputActive = false;
            if (_pendingFinish is not null && !_disposed)
                _ = Dispatcher.BeginInvoke(new Action(() => FinishHostCheck(_pendingFinish.Value.Success, _pendingFinish.Value.Message)));
        }
    }

    private void ValidateDragPoint(int x, int y)
    {
        if (_probeProcess is null || _probeProcess.HasExited || !NativeMethods.GetCursorPos(out var current)) throw new InvalidOperationException("拖动测试窗口消失");
        if (current.X != x || current.Y != y) throw new InvalidOperationException("拖动期间光标被移动，已中止");
        IntPtr root = NativeMethods.GetAncestor(NativeMethods.WindowFromPoint(current), NativeMethods.GaRoot);
        if (root != _hwnd && root != _probeProcess.MainWindowHandle) throw new InvalidOperationException("拖动进入非测试窗口，已中止");
        NativeMethods.GetWindowThreadProcessId(root, out uint process);
        if (process != Environment.ProcessId && process != _probeProcess.Id) throw new InvalidOperationException("拖动命中非测试进程");
    }

    private async Task<PetStatus> WaitForStatusAsync(Func<PetStatus, bool> predicate, int timeoutMs)
    {
        var watch = Stopwatch.StartNew();
        PetStatus? last = null;
        while (watch.ElapsedMilliseconds < timeoutMs)
        {
            var status = await GetStatusAsync();
            if (status is not null && predicate(status)) return status;
            last = status;
            await Task.Delay(80);
        }
        throw new InvalidOperationException("等待实际角色状态超时；" + (last is null ? "无状态" : DescribeStatus(last)));
    }

    private async Task ObserveReturnToIdleAsync(string label, int timeoutMs)
    {
        var watch = Stopwatch.StartNew();
        double nextLog = 0;
        while (watch.ElapsedMilliseconds < timeoutMs)
        {
            var status = await GetStatusAsync() ?? throw new InvalidOperationException("动作状态读取失败");
            if (watch.Elapsed.TotalSeconds >= nextLog || status.Id == "T02")
            {
                LogStatus(label, status);
                nextLog = watch.Elapsed.TotalSeconds + 1;
            }
            if (status.Id == "T02") return;
            await Task.Delay(100);
        }
        throw new InvalidOperationException(label + " 回待机超时");
    }

    private async Task LogStatusAsync(string label) => LogStatus(label,
        await GetStatusAsync() ?? throw new InvalidOperationException("状态读取失败"));

    private static void LogStatus(string label, PetStatus status) => Console.WriteLine($"STATUS {label} {DescribeStatus(status)}");

    private static string DescribeStatus(PetStatus status) =>
        $"frames={status.Frames} time={status.Time:F3} elapsed={status.Elapsed:F3} id={status.Id} holding={status.Holding}";

    private System.Drawing.Bitmap CaptureWindowBitmap()
    {
        if (_probeProcess is not null && !_probeProcess.HasExited)
        {
            NativeMethods.GetWindowRect(_hwnd, out var hostBounds);
            NativeMethods.GetWindowRect(_probeProcess.MainWindowHandle, out var probeBounds);
            if (hostBounds.Left < probeBounds.Left || hostBounds.Top < probeBounds.Top + 60 ||
                hostBounds.Right > probeBounds.Right || hostBounds.Bottom > probeBounds.Bottom)
                throw new InvalidOperationException($"截图范围超出隔离背景覆盖 host={hostBounds.Left},{hostBounds.Top},{hostBounds.Right},{hostBounds.Bottom} probe={probeBounds.Left},{probeBounds.Top},{probeBounds.Right},{probeBounds.Bottom}");
        }
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        var bitmap = new System.Drawing.Bitmap(rect.Right - rect.Left, rect.Bottom - rect.Top);
        using var graphics = System.Drawing.Graphics.FromImage(bitmap);
        graphics.CopyFromScreen(rect.Left, rect.Top, 0, 0, bitmap.Size);
        return bitmap;
    }

    private void CaptureWindow(string file)
    {
        using var bitmap = CaptureWindowBitmap();
        bitmap.Save(file, System.Drawing.Imaging.ImageFormat.Png);
    }

    private sealed record RealHead(double X, double Y, double RadiusX, double RadiusY);
}
