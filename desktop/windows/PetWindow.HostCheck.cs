using System.Diagnostics;
using System.Text.Json;

namespace WanzhouPet;

internal sealed partial class PetWindow
{
    private Process? _probeProcess;
    private string? _probeFile;
    private bool _inputActive;
    private (bool Success, string Message)? _pendingFinish;

    private async Task RunHostCheckAsync()
    {
        try
        {
            Console.OutputEncoding = new System.Text.UTF8Encoding(false);
            Console.WriteLine($"START host-check run={_runId}");
            if (_forceFailure) throw new InvalidOperationException("按测试参数注入失败，未发送鼠标输入");
            if (_forceTimeout)
            {
                _ = FinishHostCheckAfterTimeoutAsync();
                return;
            }
            Console.WriteLine("NOTICE 请暂时不要操作鼠标；只允许输入进入本次隔离测试窗口");
            await StartClickProbeAsync();
            Show();
            PositionHostOverProbe();
            _generation++;
            _webView.CoreWebView2.Navigate(StageUri);
            _ = FinishHostCheckAfterTimeoutAsync();
        }
        catch (Exception error) { FinishHostCheck(false, error.Message); }
    }

    private async Task StartClickProbeAsync()
    {
        _probeFile = Path.Combine(Path.GetTempPath(), "wanzhou-probe-" + _runId + ".json");
        var start = new ProcessStartInfo(Environment.ProcessPath!);
        start.ArgumentList.Add("--click-probe");
        start.ArgumentList.Add(_probeFile);
        start.UseShellExecute = true;
        _probeProcess = Process.Start(start) ?? throw new InvalidOperationException("无法启动下层探针");
        for (int i = 0; i < 50 && _probeProcess.MainWindowHandle == IntPtr.Zero; i++)
        {
            await Task.Delay(100);
            _probeProcess.Refresh();
        }
        if (_probeProcess.MainWindowHandle == IntPtr.Zero) throw new InvalidOperationException("下层探针窗口未出现");
    }

    private void PositionHostOverProbe()
    {
        if (_probeProcess is null) throw new InvalidOperationException("下层探针不存在");
        NativeMethods.GetWindowRect(_probeProcess.MainWindowHandle, out var probeRect);
        double dpi = NativeMethods.GetDpiForWindow(_probeProcess.MainWindowHandle) / 96.0;
        var topmost = new IntPtr(-1);
        NativeMethods.SetForegroundWindow(_probeProcess.MainWindowHandle);
        if (!NativeMethods.SetWindowPos(_probeProcess.MainWindowHandle, topmost, 0, 0, 0, 0,
                NativeMethods.SwpNoMove | NativeMethods.SwpNoSize | NativeMethods.SwpNoActivate))
            throw new InvalidOperationException("无法提升下层探针窗口");
        double width = _characterCheck || _restartCheck ? Width : 320;
        double height = _characterCheck || _restartCheck ? Height : 320;
        if (!NativeMethods.SetWindowPos(_hwnd, topmost, probeRect.Left + 60, probeRect.Top + 70,
                (int)(width * dpi), (int)(height * dpi), NativeMethods.SwpNoActivate))
            throw new InvalidOperationException("无法定位测试宿主窗口");
    }

    private void PositionProbeUnderHost()
    {
        if (_probeProcess is null) throw new InvalidOperationException("下层探针不存在");
        NativeMethods.GetWindowRect(_hwnd, out var hostRect);
        var topmost = new IntPtr(-1);
        int width = hostRect.Right - hostRect.Left + 120;
        int height = hostRect.Bottom - hostRect.Top + 140;
        if (!NativeMethods.SetWindowPos(_probeProcess.MainWindowHandle, topmost, hostRect.Left - 60, hostRect.Top - 70,
                width, height, NativeMethods.SwpNoActivate)) throw new InvalidOperationException("无法定位重启探针");
        NativeMethods.SetForegroundWindow(_probeProcess.MainWindowHandle);
        if (!NativeMethods.SetWindowPos(_hwnd, topmost, 0, 0, 0, 0,
                NativeMethods.SwpNoMove | NativeMethods.SwpNoSize | NativeMethods.SwpNoActivate))
            throw new InvalidOperationException("无法保持重启窗口位置");
    }

    private void EnsureTestZOrder()
    {
        if (_probeProcess is null || _probeProcess.HasExited || _hwnd == IntPtr.Zero) return;
        var topmost = new IntPtr(-1);
        NativeMethods.SetForegroundWindow(_probeProcess.MainWindowHandle);
        NativeMethods.SetWindowPos(_probeProcess.MainWindowHandle, topmost, 0, 0, 0, 0,
            NativeMethods.SwpNoMove | NativeMethods.SwpNoSize | NativeMethods.SwpNoActivate);
        NativeMethods.SetWindowPos(_hwnd, topmost, 0, 0, 0, 0,
            NativeMethods.SwpNoMove | NativeMethods.SwpNoSize | NativeMethods.SwpNoActivate);
    }

    private async Task FinishHostCheckAfterTimeoutAsync()
    {
        await Task.Delay(_forceTimeout ? 4000 : 25000);
        if (HostCheckExitCode is null && _hostCheck)
            FinishHostCheck(false, _forceTimeout ? "按测试参数注入超时，未发送鼠标输入" : "无素材实机探针超时");
    }

    private async Task RunHostSurfaceAsync()
    {
        try
        {
            const string surface = """
                (() => {
                  document.getElementById('stage').replaceChildren();
                  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
                  renderer.setSize(innerWidth,innerHeight);
                  renderer.setClearColor(0x000000,0);
                  const scene=new THREE.Scene();
                  const camera=new THREE.PerspectiveCamera(45,innerWidth/innerHeight,.1,100);
                  camera.position.z=5;
                  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),
                    new THREE.MeshBasicMaterial({color:0xff6688}));
                  scene.add(mesh);
                  renderer.render(scene,camera);
                  document.getElementById('stage').appendChild(renderer.domElement);
                  window.petHitTest=makePetHitTest(renderer);
                  window.__hostOpaqueClicks=0;
                  document.addEventListener('pointerdown',event=>{if(event.button===0)window.__hostOpaqueClicks++});
                  return petHitTest(.5,.5)&&!petHitTest(.08,.1);
                })()
                """;
            if (!await EvaluateAsync(surface)) throw new InvalidOperationException("共享轮廓判定探针失败");
            if (_closeDuringInput)
            {
                await RunCloseDuringInputAsync();
                return;
            }
            _state = HostState.Ready;
            _styleInitialized = false;
            SetDynamicClickThrough(true);
            _pointerTimer.Start();
            await Task.Delay(500);
            if (_probeProcess is null || _probeProcess.HasExited) throw new InvalidOperationException("下层探针意外退出");
            IntPtr probe = _probeProcess.MainWindowHandle;
            NativeMethods.GetWindowRect(_hwnd, out var rect);
            var scale = System.Windows.Media.VisualTreeHelper.GetDpi(this).DpiScaleX;
            Console.WriteLine($"INFO 测试窗口物理尺寸 {rect.Right - rect.Left}x{rect.Bottom - rect.Top}，缩放 {scale:P0}");
            int transparentX = rect.Left + (rect.Right - rect.Left) * 8 / 100;
            int transparentY = rect.Top + (rect.Bottom - rect.Top) / 10;
            int opaqueX = rect.Left + (rect.Right - rect.Left) / 2;
            int opaqueY = rect.Top + (rect.Bottom - rect.Top) / 2;
            var transparentPixel = CapturePixel(transparentX, transparentY);
            var opaquePixel = CapturePixel(opaqueX, opaqueY);
            if (transparentPixel.R < 245 || transparentPixel.G < 245 || transparentPixel.B < 245)
                throw new InvalidOperationException($"透明区实际画面异常 RGB={transparentPixel.R},{transparentPixel.G},{transparentPixel.B}");
            if (opaquePixel.R < 200 || opaquePixel.G > 220 || opaquePixel.B > 230)
                throw new InvalidOperationException($"不透明区实际画面异常 RGB={opaquePixel.R},{opaquePixel.G},{opaquePixel.B}");
            Console.WriteLine($"PASS 实际像素：透明区 RGB={transparentPixel.R},{transparentPixel.G},{transparentPixel.B}；球体 RGB={opaquePixel.R},{opaquePixel.G},{opaquePixel.B}");

            await RealClickAsync(transparentX, transparentY, probe);
            await Task.Delay(250);
            if (await ProbeCountAsync() != 1) throw new InvalidOperationException("透明区真实点击未到达下层");
            Console.WriteLine("PASS 透明区跨进程真实点击计数 1");

            await RealClickAsync(opaqueX, opaqueY, _hwnd);
            await Task.Delay(250);
            if (await ProbeCountAsync() != 1) throw new InvalidOperationException("不透明区误穿透到下层");
            if (!await EvaluateAsync("window.__hostOpaqueClicks===1"))
                throw new InvalidOperationException("不透明区未到达 WebView2");
            Console.WriteLine("PASS 不透明区由 WebView2 接收，下层计数保持 1");

            await RealClickAsync(transparentX, transparentY, probe);
            await Task.Delay(250);
            if (await ProbeCountAsync() != 2) throw new InvalidOperationException("从不透明区切回透明区失败");
            Console.WriteLine("PASS 再次透明区点击，下层计数 2");

            bool injected = await RealClickAsync(transparentX, transparentY, probe, true);
            if (injected || await ProbeCountAsync() != 2)
                throw new InvalidOperationException("光标移动中断用例仍发送了点击");
            Console.WriteLine("PASS 等待期间移动光标，实际按下前中止且下层计数保持 2");

            int blocked = _blockedNavigations;
            _webView.CoreWebView2.Navigate("https://example.invalid/");
            await Task.Delay(300);
            if (_blockedNavigations <= blocked || !await EvaluateAsync("typeof petHitTest==='function'"))
                throw new InvalidOperationException("外部导航未被拦截");
            Console.WriteLine("PASS 外部导航被拦截且测试页面保持运行");
            FinishHostCheck(true, "真实 WebGL、共享 petHitTest、安全中断与跨进程输入");
        }
        catch (Exception error) { FinishHostCheck(false, error.Message); }
    }

    private async Task RunCloseDuringInputAsync()
    {
        _state = HostState.Ready;
        _styleInitialized = false;
        SetDynamicClickThrough(false);
        NativeMethods.GetWindowRect(_hwnd, out var rect);
        int x = rect.Left + (rect.Right - rect.Left) / 2;
        int y = rect.Top + (rect.Bottom - rect.Top) / 2;
        var click = RealClickAsync(x, y, _hwnd);
        for (int i = 0; i < 100 && !NativeMethods.IsLeftButtonDown(); i++) await Task.Delay(20);
        if (!NativeMethods.IsLeftButtonDown()) throw new InvalidOperationException("关闭用例未进入按下状态");
        Console.WriteLine("EVENT 向本次测试 HWND 发送 WM_CLOSE");
        NativeMethods.PostMessage(_hwnd, NativeMethods.WmClose, IntPtr.Zero, IntPtr.Zero);
        await click;
    }

    private void OnTestClosing(object? sender, System.ComponentModel.CancelEventArgs args)
    {
        if (!_closeDuringInput || HostCheckExitCode is not null || !_inputActive) return;
        Console.WriteLine("EVENT Closing 首次取消，等待 finally 松开本次按键");
        args.Cancel = true;
        _pendingFinish ??= (true, "真实 WM_CLOSE 经取消、finally 松键后完成关闭");
        _testInputCancellation.Cancel();
    }

    private async Task<bool> RealClickAsync(int x, int y, IntPtr expectedRoot, bool interrupt = false)
    {
        if (_inputActive) throw new InvalidOperationException("已有测试输入正在执行");
        _inputActive = true;
        bool downSent = false;
        try
        {
            await Task.Delay(180, _testInputCancellation.Token);
            if (NativeMethods.IsMouseButtonDown()) throw new InvalidOperationException("测试开始时已有鼠标按键按下");
            EnsureTestZOrder();
            if (!NativeMethods.SetCursorPos(x, y)) throw new InvalidOperationException("无法设置测试光标位置");
            for (int i = 0; i < 30; i++)
            {
                await Task.Delay(50, _testInputCancellation.Token);
                if (interrupt && i == 2)
                {
                    NativeMethods.GetWindowRect(_probeProcess!.MainWindowHandle, out var probeRect);
                    NativeMethods.SetCursorPos(probeRect.Left + 24, probeRect.Top + 54);
                }
                if (!NativeMethods.GetCursorPos(out var cursor) || cursor.X != x || cursor.Y != y)
                {
                    if (interrupt) return false;
                    throw new InvalidOperationException($"等待期间光标移动，已取消输入 expected={x},{y} actual={(NativeMethods.GetCursorPos(out var moved) ? moved.X + "," + moved.Y : "unknown")}");
                }
                IntPtr root = NativeMethods.GetAncestor(NativeMethods.WindowFromPoint(cursor), NativeMethods.GaRoot);
                if (root == expectedRoot && !interrupt) break;
                if (i == 29) throw new InvalidOperationException("等待目标窗口超时，已取消输入");
            }
            ValidateCurrentTestPoint(x, y, expectedRoot);
            Console.WriteLine($"INPUT 按下前确认点={x},{y} 根窗口={expectedRoot}");
            NativeMethods.SendLeftButton(true);
            downSent = true;
            if (_closeDuringInput) Console.WriteLine("EVENT 本次合成左键已按下");
            await Task.Delay(60, _testInputCancellation.Token);
            return true;
        }
        finally
        {
            if (downSent)
            {
                NativeMethods.SendLeftButton(false);
                Console.WriteLine($"INPUT 已释放点={x},{y}");
                if (_closeDuringInput) Console.WriteLine("EVENT finally 已发送左键释放");
                for (int i = 0; i < 20 && NativeMethods.IsLeftButtonDown(); i++) await Task.Delay(25);
            }
            _inputActive = false;
            if (_pendingFinish is not null && !_disposed)
                _ = Dispatcher.BeginInvoke(new Action(() => FinishHostCheck(_pendingFinish.Value.Success, _pendingFinish.Value.Message)));
        }
    }

    private void ValidateCurrentTestPoint(int x, int y, IntPtr expectedRoot)
    {
        if (!NativeMethods.GetCursorPos(out var current) || current.X != x || current.Y != y)
            throw new InvalidOperationException("实际按下前光标位置改变，已取消输入");
        if (NativeMethods.IsMouseButtonDown()) throw new InvalidOperationException("用户正在操作鼠标，已取消输入");
        if (_probeProcess is null || _probeProcess.HasExited || !NativeMethods.IsWindowVisible(expectedRoot))
            throw new InvalidOperationException("测试窗口已消失，已取消输入");
        int currentProcess = Environment.ProcessId;
        uint expectedProcess = expectedRoot == _hwnd ? (uint)currentProcess : (uint)_probeProcess.Id;
        if (expectedRoot != _hwnd && expectedRoot != _probeProcess.MainWindowHandle)
            throw new InvalidOperationException("目标不是本次测试窗口");
        NativeMethods.GetWindowThreadProcessId(expectedRoot, out uint actualExpectedProcess);
        if (actualExpectedProcess != expectedProcess || actualExpectedProcess != currentProcess && actualExpectedProcess != _probeProcess.Id)
            throw new InvalidOperationException("测试窗口进程不匹配");
        if (!NativeMethods.GetWindowRect(expectedRoot, out var rect) || x < rect.Left || x >= rect.Right || y < rect.Top || y >= rect.Bottom)
            throw new InvalidOperationException("目标点已不在测试窗口内");
        IntPtr root = NativeMethods.GetAncestor(NativeMethods.WindowFromPoint(current), NativeMethods.GaRoot);
        NativeMethods.GetWindowThreadProcessId(root, out uint hitProcess);
        if (root != expectedRoot || hitProcess != expectedProcess)
            throw new InvalidOperationException("实际按下前命中了非预期窗口，已取消输入");
    }

    private static System.Drawing.Color CapturePixel(int x, int y)
    {
        using var bitmap = new System.Drawing.Bitmap(1, 1);
        using var graphics = System.Drawing.Graphics.FromImage(bitmap);
        graphics.CopyFromScreen(x, y, 0, 0, new System.Drawing.Size(1, 1));
        return bitmap.GetPixel(0, 0);
    }

    private async Task<int> ProbeCountAsync()
    {
        if (_probeFile is null) throw new InvalidOperationException("探针计数文件未配置");
        for (int i = 0; i < 30; i++)
        {
            try
            {
                using var document = JsonDocument.Parse(await File.ReadAllTextAsync(_probeFile));
                if (document.RootElement.GetProperty("processId").GetInt32() != _probeProcess?.Id)
                    throw new InvalidOperationException("探针进程归属不匹配");
                return document.RootElement.GetProperty("count").GetInt32();
            }
            catch (IOException) when (i < 29) { await Task.Delay(50); }
            catch (JsonException) when (i < 29) { await Task.Delay(50); }
        }
        throw new InvalidOperationException("探针计数读取超时");
    }

    private async Task<System.Drawing.Rectangle> ProbeClientAreaAsync()
    {
        if (_probeFile is null) throw new InvalidOperationException("探针区域文件未配置");
        using var document = JsonDocument.Parse(await File.ReadAllTextAsync(_probeFile));
        var root = document.RootElement;
        return System.Drawing.Rectangle.FromLTRB(root.GetProperty("clientLeft").GetInt32(), root.GetProperty("clientTop").GetInt32(),
            root.GetProperty("clientRight").GetInt32(), root.GetProperty("clientBottom").GetInt32());
    }

    private async Task WaitProbeCountAsync(int expected)
    {
        var watch = Stopwatch.StartNew();
        while (watch.ElapsedMilliseconds < 2500)
        {
            if (await ProbeCountAsync() == expected) return;
            await Task.Delay(60);
        }
        throw new InvalidOperationException("探针计数有界等待超时，实际=" + await ProbeCountAsync());
    }

    private void FinishHostCheck(bool success, string message)
    {
        if (HostCheckExitCode is not null || _disposed) return;
        if (_inputActive)
        {
            _pendingFinish ??= (success, message);
            _testInputCancellation.Cancel();
            return;
        }
        if (_closeDuringInput && NativeMethods.IsLeftButtonDown())
        {
            success = false;
            message = "输入关闭后左键仍未释放";
        }
        HostCheckExitCode = success ? 0 : 1;
        Console.WriteLine((success ? "PASS " : "FAIL ") + message);
        string mode = _characterCheck || _restartCheck ? "character-check" : "host-check";
        Console.WriteLine($"DONE {mode} run={_runId} exit={HostCheckExitCode}");
        try
        {
            if (_resultFile is not null)
            {
                var result = new Dictionary<string, object?>
                {
                    ["runId"] = _runId, ["status"] = success ? "PASS" : "FAIL", ["message"] = message
                };
                foreach (var entry in _characterResult) result[entry.Key] = entry.Value;
                File.WriteAllText(_resultFile, JsonSerializer.Serialize(result));
            }
            if (_probeProcess is not null && !_probeProcess.HasExited)
            {
                _probeProcess.CloseMainWindow();
                if (!_probeProcess.WaitForExit(1500)) _probeProcess.Kill();
            }
            _probeProcess?.Dispose();
            if (_probeFile is not null && File.Exists(_probeFile)) File.Delete(_probeFile);
        }
        catch (Exception error) when (error is InvalidOperationException or IOException or UnauthorizedAccessException or System.ComponentModel.Win32Exception) { }
        if (!success) _state = HostState.Failed;
        Close();
    }
}
