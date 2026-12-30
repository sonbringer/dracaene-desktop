using System.Diagnostics;
using System.Text.Json;
using System.Windows;
using System.Windows.Media;
using Microsoft.Win32;
using WinForms = System.Windows.Forms;

namespace WanzhouPet;

internal sealed partial class PetWindow
{
    private UserSettingsStore? _userSettings;
    private double _marginLeft;
    private double _marginTop;
    private double _marginRight;
    private double _marginBottom;
    private bool _dailyHidden;
    private bool _userPaused;
    private bool _fullThrough;
    private bool _asleep;
    private string? _activeConfiguration;
    private readonly List<DateTime> _failureTimes = new();
    private JsonElement? _readyFaces;
    private WinForms.TrackBar? _pitchTrack;
    private WinForms.TrackBar? _yawTrack;
    private WinForms.TrackBar? _sizeTrack;
    private WinForms.ToolStripMenuItem? _visibilityItem;
    private WinForms.ToolStripMenuItem? _pauseItem;
    private WinForms.ToolStripMenuItem? _throughItem;
    private bool _updatingTracks;
    private DateTime _lastWheelAt;
    private readonly Queue<(double X, double Y)> _strokeQueue = new();
    private bool _strokeBusy;

    private void InitializeDaily()
    {
        SystemEvents.DisplaySettingsChanged += OnDisplaySettingsChanged;
        SystemEvents.PowerModeChanged += OnPowerModeChanged;
    }

    private void ConfigureDailyTray()
    {
        _visibilityItem = new WinForms.ToolStripMenuItem("隐藏小挽昼");
        _visibilityItem.Click += (_, _) => ToggleVisibility();
        _pauseItem = new WinForms.ToolStripMenuItem("暂停动画");
        _pauseItem.Click += (_, _) => TogglePause();
        _throughItem = new WinForms.ToolStripMenuItem("完全鼠标穿透");
        _throughItem.Click += (_, _) => ToggleFullThrough();
        AddTrayBeforeExit(_visibilityItem);
        AddTrayBeforeExit(_pauseItem);
        AddTrayBeforeExit(_throughItem);
        AddTrayBeforeExit(new WinForms.ToolStripSeparator());
        var reload = new WinForms.ToolStripMenuItem("重载配置");
        reload.Click += async (_, _) => await ReloadConfigurationAsync();
        AddTrayBeforeExit(reload);
        var open = new WinForms.ToolStripMenuItem("打开配置目录");
        open.Click += (_, _) => OpenConfigurationDirectory();
        AddTrayBeforeExit(open);
        var about = new WinForms.ToolStripMenuItem("关于小挽昼");
        about.Click += (_, _) => WinForms.MessageBox.Show("小挽昼 0.1.0\n独立 3D 桌宠 · 非官方学习项目\n素材仅从本机读取。", "关于", WinForms.MessageBoxButtons.OK, WinForms.MessageBoxIcon.Information);
        AddTrayBeforeExit(about);
        var license = new WinForms.ToolStripMenuItem("第三方许可");
        license.Click += (_, _) => OpenThirdPartyLicense();
        AddTrayBeforeExit(license);
        _trayMenu.Opening += (_, _) =>
        {
            if (_visibilityItem is not null) _visibilityItem.Text = _dailyHidden ? "显示小挽昼" : "隐藏小挽昼";
            if (_pauseItem is not null) _pauseItem.Text = _userPaused ? "继续动画" : "暂停动画";
            if (_throughItem is not null) _throughItem.Checked = _fullThrough;
        };
    }

    private void AddTrayBeforeExit(WinForms.ToolStripItem item) => _trayMenu.Items.Insert(_trayMenu.Items.Count - 1, item);

    private void AppendDailyMenuItems()
    {
        var faces = new WinForms.ToolStripMenuItem("表情");
        if (_readyFaces is { ValueKind: JsonValueKind.Array } value)
        {
            foreach (var entry in value.EnumerateArray())
            {
                if (!entry.TryGetProperty("id", out var idValue) || idValue.ValueKind != JsonValueKind.String ||
                    !entry.TryGetProperty("title", out var titleValue) || titleValue.ValueKind != JsonValueKind.String) continue;
                string? id = idValue.GetString();
                string? title = titleValue.GetString();
                if (id is null || title is null) continue;
                var item = new WinForms.ToolStripMenuItem(title) { Tag = id, Checked = _preferences.Face == id };
                item.Click += (_, _) => SelectFace(id);
                faces.DropDownItems.Add(item);
            }
        }
        faces.DropDownOpening += (_, _) =>
        {
            foreach (WinForms.ToolStripItem entry in faces.DropDownItems)
                if (entry is WinForms.ToolStripMenuItem face) face.Checked = face.Tag as string == _preferences.Face;
        };
        _petMenu.Items.Add(faces);

        var view = new WinForms.ToolStripMenuItem("视角与大小");
        _pitchTrack = AddSlider(view, "上下", -1800, 1800, (int)Math.Round((_preferences.Pitch ?? 20) * 10), "°", 10, SetPitch);
        _yawTrack = AddSlider(view, "左右", -1800, 1800, (int)Math.Round(_preferences.Yaw * 10), "°", 10, SetYaw);
        int initialSize = (int)Math.Round(CurrentSizePercent());
        var sizeRange = SizePercentRange();
        _sizeTrack = AddSlider(view, "大小", sizeRange.Minimum, sizeRange.Maximum, initialSize, "%", 1, value => ResizeToPercent((int)value));
        AddViewAction(view, "面朝左（90°）", () => SetYaw(90));
        AddViewAction(view, "面朝右（−90°）", () => SetYaw(-90));
        AddViewAction(view, "恢复正面（0°）", () => SetYaw(0));
        AddViewAction(view, "恢复 20° 俯角", ResetPitch);
        AddViewAction(view, "恢复默认大小（100%）", () => ResizeToPercent(100));
        _petMenu.Items.Add(view);
        var reload = new WinForms.ToolStripMenuItem("重载配置");
        reload.Click += async (_, _) => await ReloadConfigurationAsync();
        _petMenu.Items.Add(reload);
        var home = new WinForms.ToolStripMenuItem("回到初始位置");
        home.Click += (_, _) => FindPet();
        _petMenu.Items.Add(home);
        var quit = new WinForms.ToolStripMenuItem("退出小挽昼");
        quit.Click += (_, _) => Close();
        _petMenu.Items.Add(quit);
    }

    private static void AddViewAction(WinForms.ToolStripMenuItem menu, string title, Action action)
    {
        var item = new WinForms.ToolStripMenuItem(title);
        item.Click += (_, _) => action();
        menu.DropDownItems.Add(item);
    }

    private WinForms.TrackBar AddSlider(WinForms.ToolStripMenuItem menu, string title, int minimum, int maximum,
        int value, string suffix, double divisor, Action<double> changed)
    {
        var panel = new WinForms.Panel { Width = 300, Height = 38 };
        var caption = new WinForms.Label { Text = title, Left = 8, Top = 9, Width = 45 };
        var readout = new WinForms.Label { Text = (value / divisor).ToString("0.#") + suffix,
            Left = 242, Top = 9, Width = 50, TextAlign = System.Drawing.ContentAlignment.MiddleRight };
        var track = new WinForms.TrackBar
        {
            Left = 54, Top = 4, Width = 184, Height = 30, Minimum = minimum, Maximum = maximum,
            Value = Math.Clamp(value, minimum, maximum), TickStyle = WinForms.TickStyle.None
        };
        track.ValueChanged += (_, _) =>
        {
            readout.Text = (track.Value / divisor).ToString("0.#") + suffix;
            if (_updatingTracks) return;
            changed(track.Value / divisor);
        };
        panel.Controls.Add(caption);
        panel.Controls.Add(track);
        panel.Controls.Add(readout);
        menu.DropDownItems.Add(new WinForms.ToolStripControlHost(panel) { Padding = new WinForms.Padding(2) });
        return track;
    }

    private void SelectFace(string id)
    {
        _preferences.Face = id;
        ApplyDailyAppearance();
    }

    private void SetPitch(double angle)
    {
        _preferences.Pitch = Math.Round(Math.Clamp(angle, -180, 180), 1);
        ApplyDailyAppearance();
    }

    private void SetYaw(double angle)
    {
        _preferences.Yaw = Math.Round(Math.Clamp(angle, -180, 180), 1);
        ApplyDailyAppearance();
    }

    private void ResetPitch()
    {
        _preferences.Pitch = null;
        ApplyDailyAppearance();
    }

    private void ApplyDailyAppearance(bool save = true)
    {
        double pitch = _preferences.Pitch ?? 20;
        double yaw = _preferences.Yaw;
        string face = _preferences.Face;
        PlaceLogical(LogicalFrame());
        string pitchScript = _preferences.Pitch is null ? "window.petResetPitch?.()" : $"window.petPitch?.({pitch.ToString("R", System.Globalization.CultureInfo.InvariantCulture)})";
        string faceJson = JsonSerializer.Serialize(face);
        _ = ExecuteSafeAsync($"(()=>{{window.petYaw?.({yaw.ToString("R", System.Globalization.CultureInfo.InvariantCulture)});{pitchScript};window.petExpression?.({faceJson});}})()");
        if (save)
        {
            try { _preferences.Save(); }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
        }
        UpdateTrackValue(_pitchTrack, (int)Math.Round(pitch * 10));
        UpdateTrackValue(_yawTrack, (int)Math.Round(yaw * 10));
    }

    private void UpdateTrackValue(WinForms.TrackBar? track, int value)
    {
        if (track is null || track.Value == value) return;
        _updatingTracks = true;
        try { track.Value = Math.Clamp(value, track.Minimum, track.Maximum); }
        finally { _updatingTracks = false; }
    }

    private (int Minimum, int Maximum) SizePercentRange()
    {
        var dpi = VisualTreeHelper.GetDpi(this);
        var area = _hwnd == IntPtr.Zero ? SystemParameters.WorkArea : ToLogical(WinForms.Screen.FromHandle(_hwnd).WorkingArea, dpi);
        double initial = InitialLogicalHeight();
        double minimumHeight = Math.Min(190, area.Height);
        double maximumHeight = Math.Max(minimumHeight, Math.Floor(Math.Min(area.Height * .94, area.Width / 1.05)));
        int minimum = (int)Math.Ceiling(100 * minimumHeight / initial);
        int maximum = Math.Max(minimum, (int)Math.Floor(100 * maximumHeight / initial));
        return (minimum, maximum);
    }

    private void UpdateSizeRange()
    {
        if (_sizeTrack is null) return;
        var range = SizePercentRange();
        _updatingTracks = true;
        try
        {
            _sizeTrack.Minimum = range.Minimum;
            _sizeTrack.Maximum = range.Maximum;
            _sizeTrack.Value = Math.Clamp(_sizeTrack.Value, range.Minimum, range.Maximum);
        }
        finally { _updatingTracks = false; }
    }

    private double InitialLogicalHeight()
    {
        var area = SystemParameters.WorkArea;
        return Math.Floor(Math.Min(Math.Min(area.Height * .51, 410), area.Width / 1.05));
    }

    private double CurrentSizePercent()
    {
        double initial = InitialLogicalHeight();
        return initial > 0 ? Math.Round(100 * LogicalFrame().Height / initial) : 100;
    }

    private void ResizeToPercent(int percent)
    {
        ResizeLogicalHeight(InitialLogicalHeight() * percent / 100);
        UpdateTrackValue(_sizeTrack, (int)CurrentSizePercent());
    }

    private void ResizeLogicalHeight(double requested)
    {
        var logical = LogicalFrame();
        var dpi = VisualTreeHelper.GetDpi(this);
        var area = _hwnd == IntPtr.Zero ? SystemParameters.WorkArea : ToLogical(WinForms.Screen.FromHandle(_hwnd).WorkingArea, dpi);
        double minimum = Math.Min(190, area.Height);
        double maximum = Math.Max(minimum, Math.Floor(Math.Min(area.Height * .94, area.Width / 1.05)));
        double height = Math.Clamp(Math.Round(requested), minimum, maximum);
        double width = Math.Floor(height * 1.05);
        double left = logical.X + (logical.Width - width) / 2;
        double top = logical.Bottom - height;
        left = Math.Clamp(left, area.Left, Math.Max(area.Left, area.Right - width));
        top = Math.Clamp(top, area.Top, Math.Max(area.Top, area.Bottom - height));
        PlaceLogical(new System.Windows.Rect(left, top, width, height));
        if (_ready) SavePosition();
        UpdateTrackValue(_sizeTrack, (int)CurrentSizePercent());
    }

    private static System.Windows.Rect ToLogical(System.Drawing.Rectangle value, System.Windows.DpiScale dpi) =>
        new(value.Left / dpi.DpiScaleX, value.Top / dpi.DpiScaleY,
            value.Width / dpi.DpiScaleX, value.Height / dpi.DpiScaleY);

    private System.Windows.Rect LogicalFrame()
    {
        return new System.Windows.Rect(Left + _marginLeft, Top + _marginTop,
            Math.Max(1, Width - _marginLeft - _marginRight), Math.Max(1, Height - _marginTop - _marginBottom));
    }

    private void PlaceLogical(System.Windows.Rect frame)
    {
        double yaw = _preferences.Yaw;
        double pitch = _preferences.Pitch ?? 20;
        bool extended = yaw != 0 || pitch != 20;
        double pad = extended ? frame.Height : 0;
        double angle = pitch * Math.PI / 180;
        double low = Math.Max(0, -Math.Sin(angle));
        double inverted = Math.Max(0, -Math.Cos(angle));
        double horizontal = Math.Max(0, 1 - 3 * Math.Max(0, Math.Sin(angle)));
        double side = Math.Round(pad * (.26 + .12 * horizontal + .42 * low));
        double bottom = Math.Round(pad * (.53 + .34 * low));
        double top = Math.Round(pad * (.12 + .71 * low + .58 * inverted));
        _marginLeft = _marginRight = side;
        _marginBottom = bottom;
        _marginTop = top;
        Left = frame.X - side;
        Top = frame.Y - top;
        Width = frame.Width + 2 * side;
        Height = frame.Height + bottom + top;
        if (_ready)
            _ = ExecuteSafeAsync($"window.petViewport?.({frame.Height.ToString("R", System.Globalization.CultureInfo.InvariantCulture)},{(bottom - top).ToString("R", System.Globalization.CultureInfo.InvariantCulture)})");
    }

    private void SetInitialPosition()
    {
        var area = SystemParameters.WorkArea;
        var logical = LogicalFrame();
        double initial = InitialLogicalHeight();
        double height = logical.Height >= 100 && logical.Height <= 10000 ? logical.Height : initial;
        double width = logical.Width >= 100 && logical.Width <= 10000 ? logical.Width : Math.Floor(height * 1.05);
        double fit = Math.Min(1, Math.Min(area.Width / width, area.Height / height));
        width = Math.Floor(width * fit);
        height = Math.Floor(height * fit);
        double left = Math.Max(area.Left, area.Right - width - 72);
        double top = Math.Max(area.Top, area.Bottom - height - 100);
        PlaceLogical(new System.Windows.Rect(left, top, width, height));
    }

    private async Task ReloadConfigurationAsync()
    {
        if (!_ready || _userSettings is null) return;
        try
        {
            string settings = _userSettings.ReadCurrent();
            string payload = JsonSerializer.Serialize(settings);
            string result = await _webView.CoreWebView2.ExecuteScriptAsync(
                $"(()=>window.petConfigure(JSON.parse({payload})))()").WaitAsync(TimeSpan.FromSeconds(5));
            using var document = JsonDocument.Parse(result);
            if (document.RootElement.ValueKind != JsonValueKind.Object ||
                !document.RootElement.TryGetProperty("items", out _)) throw new InvalidDataException("配置未返回有效动作菜单。");
            try { _userSettings.Accept(settings); }
            catch
            {
                if (_activeConfiguration is not null)
                {
                    string previous = JsonSerializer.Serialize(_activeConfiguration);
                    await _webView.CoreWebView2.ExecuteScriptAsync(
                        $"(()=>window.petConfigure(JSON.parse({previous})))()").WaitAsync(TimeSpan.FromSeconds(5));
                }
                throw;
            }
            BuildPetMenu(document.RootElement.Clone());
            _activeConfiguration = settings;
            _preferences.Pitch = null;
            _preferences.Yaw = 0;
            _preferences.Face = "default";
            ResizeToPercent(100);
            ApplyDailyAppearance();
            Console.WriteLine("PASS 配置重载成功，恢复默认外观且保留当前动作");
        }
        catch (Exception error)
        {
            if (_hostCheck || _characterCheck || _restartCheck) Console.WriteLine("EXPECTED 配置错误被保留：" + error.Message);
            else WinForms.MessageBox.Show("配置重载失败，已保留原菜单、外观和文件。\n" + error.Message,
                "小挽昼", WinForms.MessageBoxButtons.OK, WinForms.MessageBoxIcon.Warning);
        }
    }

    private void OnDailyMouseMove(object sender, System.Windows.Input.MouseEventArgs args)
    {
        if (!_ready || _pressed || _dailyHidden || _asleep || _fullThrough || NativeMethods.IsMouseButtonDown()) return;
        var point = args.GetPosition(_webView);
        if (ActualWidth <= 0 || ActualHeight <= 0) return;
        _strokeQueue.Enqueue((point.X / ActualWidth, point.Y / ActualHeight));
#if WIN002_TEST
        _strokeSequence++;
        _lastStrokeEvent = (point.X / ActualWidth, point.Y / ActualHeight);
#endif
        if (!_strokeBusy) _ = DrainStrokeQueueAsync();
    }

    private async Task DrainStrokeQueueAsync()
    {
        if (_strokeBusy) return;
        _strokeBusy = true;
        try
        {
            while (_strokeQueue.Count > 0 && _ready && !_pressed && !_dailyHidden && !_asleep && !_fullThrough)
            {
                var point = _strokeQueue.Dequeue();
                string x = point.X.ToString("R", System.Globalization.CultureInfo.InvariantCulture);
                string y = point.Y.ToString("R", System.Globalization.CultureInfo.InvariantCulture);
                bool triggered = await EvaluateAsync($"window.petStroke?.({x},{y}) === true");
                if (_characterCheck) Console.WriteLine($"STROKE point={x},{y} result={triggered}");
            }
        }
        catch (Exception error) when (error is InvalidOperationException or TimeoutException or System.Runtime.InteropServices.COMException or JsonException)
        {
            if (_characterCheck) Console.WriteLine("STROKE 采样失败：" + error.Message);
        }
        finally { _strokeBusy = false; }
    }

    private void OnDailyMouseWheel(object sender, System.Windows.Input.MouseWheelEventArgs args)
    {
        if (!_ready || _pressed || _dailyHidden || _asleep || _fullThrough || _userPaused) return;
        if (_characterCheck) Console.WriteLine("WHEEL WPF 收到事件");
        var point = args.GetPosition(_webView);
        double x = point.X / ActualWidth, y = point.Y / ActualHeight;
        QueueDailyWheel(args.Delta, point.X / ActualWidth, point.Y / ActualHeight);
        args.Handled = true;
    }

    private void QueueDailyWheel(double delta, double x, double y, string source = "WPF")
    {
        if (!double.IsFinite(delta) || delta == 0 || DateTime.UtcNow - _lastWheelAt < TimeSpan.FromMilliseconds(80)) return;
        _lastWheelAt = DateTime.UtcNow;
        if (_characterCheck) Console.WriteLine($"WHEEL 来源={source} delta={delta}");
        _ = ResizeAfterWheelHitAsync(_generation, x, y, (int)Math.Sign(delta));
    }

    private async Task ResizeAfterWheelHitAsync(int generation, double x, double y, int delta)
    {
        string sx = x.ToString("R", System.Globalization.CultureInfo.InvariantCulture);
        string sy = y.ToString("R", System.Globalization.CultureInfo.InvariantCulture);
        bool hit = await EvaluateAsync($"window.petHitTest?.({sx},{sy}) === true");
        if (_characterCheck) Console.WriteLine($"WHEEL 处理 generation={generation} current={_generation} hit={hit}");
        if (generation != _generation || !_ready || _pressed || _dailyHidden || _fullThrough || !hit) return;
        ResizeLogicalHeight(LogicalFrame().Height + Math.Sign(delta) * 12);
    }

    private void ToggleVisibility()
    {
        _dailyHidden = !_dailyHidden;
        SyncDailyActivity();
    }

    private void TogglePause()
    {
        _userPaused = !_userPaused;
        SyncDailyActivity();
    }

    private void ToggleFullThrough()
    {
        _fullThrough = !_fullThrough;
        SyncDailyActivity();
    }

    private void SyncDailyActivity()
    {
        bool stop = _dailyHidden || _asleep;
        if (stop || _fullThrough) _strokeQueue.Clear();
        if (_ready) _ = ExecuteSafeAsync($"window.petPause?.({(_userPaused || stop ? "true" : "false")})");
        if (stop)
        {
            Hide();
            _pointerTimer.Stop();
            SetDynamicClickThrough(true);
            return;
        }
        if (_ready && !IsVisible) Show();
        if (_fullThrough)
        {
            _pointerTimer.Stop();
            SetDynamicClickThrough(true);
        }
        else if (_ready)
        {
            _pointerTimer.Start();
            SetDynamicClickThrough(false);
        }
    }

    internal void RevealPet()
    {
        if (_disposed) return;
        if (!_ready)
        {
            if (!_bridgeInitialized) _ = InitializeAsync();
            else ChooseModel();
            return;
        }
        _dailyHidden = false;
        _fullThrough = false;
        _asleep = false;
        WindowState = WindowState.Normal;
        SyncDailyActivity();
    }

    private void OpenConfigurationDirectory()
    {
        try
        {
            _userSettings?.Prepare();
            Process.Start(new ProcessStartInfo("explorer.exe") { UseShellExecute = true, Arguments = "\"" + _preferences.HomeDirectory + "\"" });
        }
        catch (Exception error)
        {
            WinForms.MessageBox.Show(error.Message, "打开配置目录失败");
        }
    }

    private void OpenThirdPartyLicense()
    {
        try
        {
            var start = new ProcessStartInfo("notepad.exe");
            start.ArgumentList.Add(Path.Combine(_resourceDirectory, "ThirdParty.txt"));
            start.UseShellExecute = true;
            Process.Start(start);
        }
        catch (Exception error)
        {
            WinForms.MessageBox.Show(error.Message, "第三方许可");
        }
    }

    private void OnDisplaySettingsChanged(object? sender, EventArgs args)
    {
        if (!_disposed) Dispatcher.BeginInvoke(CheckActualScreen);
    }

    private void OnPowerModeChanged(object? sender, PowerModeChangedEventArgs args)
    {
        if (_disposed) return;
        Dispatcher.BeginInvoke(() =>
        {
            _asleep = args.Mode == PowerModes.Suspend;
            if (!_asleep) CheckActualScreen();
            SyncDailyActivity();
        });
    }

    private void CheckActualScreen()
    {
        UpdateSizeRange();
        if (!_ready || _hwnd == IntPtr.Zero || !NativeMethods.GetWindowRect(_hwnd, out var outer)) return;
        var dpi = VisualTreeHelper.GetDpi(this);
        var logical = new System.Drawing.Rectangle(
            (int)(outer.Left + _marginLeft * dpi.DpiScaleX), (int)(outer.Top + _marginTop * dpi.DpiScaleY),
            (int)(outer.Right - outer.Left - (_marginLeft + _marginRight) * dpi.DpiScaleX),
            (int)(outer.Bottom - outer.Top - (_marginTop + _marginBottom) * dpi.DpiScaleY));
        var center = new System.Drawing.Point(logical.Left + logical.Width / 2, logical.Top + logical.Height / 2);
        bool fits = WinForms.Screen.AllScreens.Any(screen => screen.WorkingArea.Contains(center) &&
            logical.Width <= screen.WorkingArea.Width && logical.Height <= screen.WorkingArea.Height);
        if (!fits) FindPet();
    }

    private void HandleWebViewProcessFailure(string reason)
    {
        FailForGeneration(_generation, "WebView2 进程异常：" + reason);
    }

    private void ScheduleLimitedRetry()
    {
        if (_hostCheck || _characterCheck || _restartCheck || _failedFolder is null) return;
        _failureTimes.RemoveAll(time => DateTime.UtcNow - time > TimeSpan.FromMinutes(1));
        if (_failureTimes.Count >= 2) return;
        _failureTimes.Add(DateTime.UtcNow);
        int generation = _generation;
        int delay = _failureTimes.Count * 1200;
        _ = RetryAfterFailureAsync(generation, delay);
    }

    private async Task RetryAfterFailureAsync(int generation, int delay)
    {
        await Task.Delay(delay);
        if (_state == HostState.Failed && generation == _generation && _failedFolder is not null)
            LoadModel(_failedFolder);
    }

    private void DisposeDaily()
    {
        SystemEvents.DisplaySettingsChanged -= OnDisplaySettingsChanged;
        SystemEvents.PowerModeChanged -= OnPowerModeChanged;
    }
}
