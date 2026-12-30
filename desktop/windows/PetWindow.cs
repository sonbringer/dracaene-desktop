using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Win32;
using WinForms = System.Windows.Forms;

namespace WanzhouPet;

internal sealed partial class PetWindow : Window
{
    private const string StageUri = "https://app.wanzhou.local/stage.html";
    private readonly HostPreferences _preferences;
    private readonly bool _hostCheck;
    private readonly bool _characterCheck;
    private readonly bool _restartCheck;
    private readonly bool _forceFailure;
    private readonly bool _forceTimeout;
    private readonly bool _forceInitFailure;
    private readonly bool _failInitOnce;
    private readonly bool _recoverInit;
    private readonly bool _directDragCheck;
    private readonly bool _findOnlyCheck;
    private readonly bool _menuOnlyCheck;
    private readonly bool _dailyCheck;
    private readonly bool _closeDuringInput;
    private readonly string? _dailyPart;
    private readonly string _userDataDirectory;
    private readonly string? _resultFile;
    private readonly string _runId;
    private readonly string? _modelArgument;
    private readonly string _resourceDirectory = Path.Combine(AppContext.BaseDirectory, "runtime");
    private readonly WebView2CompositionControl _webView = new() { DefaultBackgroundColor = System.Drawing.Color.Transparent };
    private readonly WinForms.NotifyIcon _tray = new() { Text = "小挽昼", Visible = true };
    private readonly WinForms.ContextMenuStrip _trayMenu = new();
    private readonly WinForms.ContextMenuStrip _petMenu = new();
    private readonly WinForms.ToolStripMenuItem _statusItem = new("正在准备小挽昼") { Enabled = false };
    private readonly WinForms.ToolStripMenuItem _retryItem = new("重试载入", null) { Visible = false };
    private readonly DispatcherTimer _pointerTimer = new() { Interval = TimeSpan.FromSeconds(1.0 / 60.0) };
    private readonly CancellationTokenSource _testInputCancellation = new();
    private ModelFolder? _folder;
#if WIN002_TEST
    private TaskCompletionSource<bool>? _characterReady;
#endif
    private HwndSource? _source;
    private IntPtr _hwnd;
    private ulong _navigationId;
    private int _navigationGeneration;
    private int _generation;
    private int _blockedNavigations;
    private enum HostState { Loading, Ready, Failed, Exiting }
    private HostState _state = HostState.Loading;
    private bool _ready => _state == HostState.Ready;
    private CancellationTokenSource? _loadCancellation;
    private ModelFolder? _pendingFolder;
    private ModelFolder? _failedFolder;
    private string _lastError = "";
    private bool _initializing;
    private bool _bridgeInitialized;
    private bool _eventsRegistered;
    private bool _initFailureInjected;
    private bool _sampling;
    private bool _clickThrough;
    private bool _styleInitialized;
    private bool _selecting;
    private bool _disposed;
    private bool _pressed;
    private bool _moved;
    private NativeMethods.Point _pressCursor;
    private NativeMethods.Rect _pressWindow;
    private WinForms.ToolStripMenuItem? _shortcutItem;
    private string _shortcutTitle = "坐盾";
    private string _shortcutRelease = "起身收盾";

    internal PetWindow(HostPreferences preferences, string? modelArgument, bool hostCheck = false,
        bool characterCheck = false, bool restartCheck = false, string? userDataDirectory = null,
        string? resultFile = null, string runId = "", bool forceFailure = false, bool forceTimeout = false,
        bool directDragCheck = false, bool forceInitFailure = false, bool failInitOnce = false, bool recoverInit = false,
        bool findOnlyCheck = false, bool menuOnlyCheck = false, bool dailyCheck = false, string? dailyPart = null,
        bool closeDuringInput = false)
    {
        _preferences = preferences;
        _hostCheck = hostCheck;
        _characterCheck = characterCheck;
        _restartCheck = restartCheck;
        _userDataDirectory = userDataDirectory ?? Path.Combine(AppContext.BaseDirectory, "WebView2");
        _resultFile = resultFile;
        _runId = runId;
        _forceFailure = forceFailure;
        _forceTimeout = forceTimeout;
        _directDragCheck = directDragCheck;
        _forceInitFailure = forceInitFailure;
        _failInitOnce = failInitOnce;
        _recoverInit = recoverInit;
        _findOnlyCheck = findOnlyCheck;
        _menuOnlyCheck = menuOnlyCheck;
        _dailyCheck = dailyCheck;
        _dailyPart = dailyPart;
        _closeDuringInput = closeDuringInput;
        _modelArgument = modelArgument;
        Title = "小挽昼";
        Width = 430.5;
        Height = 410;
        WindowStyle = WindowStyle.None;
        ResizeMode = ResizeMode.NoResize;
        AllowsTransparency = true;
        Background = System.Windows.Media.Brushes.Transparent;
        Topmost = true;
        ShowActivated = false;
        ShowInTaskbar = true;
        Icon = BitmapFrame.Create(new Uri("pack://application:,,,/Assets/Pet.ico", UriKind.Absolute));
        Content = _webView;
        RestoreOrResetPosition();
        ConfigureTray();
        SourceInitialized += OnSourceInitialized;
        Loaded += async (_, _) => await InitializeAsync();
        Closing += (_, _) => SavePosition();
#if WIN002_TEST
        Closing += OnTestClosing;
#endif
        Closed += (_, _) => DisposeHost();
        _pointerTimer.Tick += async (_, _) => await PointerTickAsync();
        MouseWheel += OnDailyMouseWheel;
        MouseMove += OnDailyMouseMove;
        SystemEvents.UserPreferenceChanged += OnUserPreferenceChanged;
        InitializeDaily();
    }

    internal static string ThemeIconName(int? systemUsesLightTheme) => systemUsesLightTheme switch
    {
        0 => "TrayOnDark.ico",
        1 => "TrayOnLight.ico",
        _ => "Pet.ico"
    };

    private void ConfigureTray()
    {
        UpdateTrayIcon();
        _trayMenu.Items.Add(_statusItem);
        _retryItem.Click += (_, _) => RetryLoad();
        _trayMenu.Items.Add(_retryItem);
        _trayMenu.Items.Add("选择模型文件夹…", null, (_, _) => ChooseModel());
        _trayMenu.Items.Add("找回小挽昼", null, (_, _) => FindPet());
        _trayMenu.Items.Add(new WinForms.ToolStripSeparator());
        _trayMenu.Items.Add("退出小挽昼", null, (_, _) => Close());
        _tray.ContextMenuStrip = _trayMenu;
        _tray.DoubleClick += (_, _) => RevealPet();
        ConfigureDailyTray();
    }

    private void UpdateTrayIcon()
    {
        int? theme = Registry.GetValue(
            @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
            "SystemUsesLightTheme", null) as int?;
        using var stream = System.Windows.Application.GetResourceStream(
            new Uri("pack://application:,,,/Assets/" + ThemeIconName(theme), UriKind.Absolute)).Stream;
        var next = new System.Drawing.Icon(stream);
        var previous = _tray.Icon;
        _tray.Icon = next;
        previous?.Dispose();
    }

    private void OnUserPreferenceChanged(object sender, UserPreferenceChangedEventArgs args)
    {
        if (!_disposed) Dispatcher.BeginInvoke(UpdateTrayIcon);
    }

    private void OnSourceInitialized(object? sender, EventArgs args)
    {
        _source = (HwndSource)PresentationSource.FromVisual(this)!;
        _source.AddHook(WindowMessageHook);
        _hwnd = _source.Handle;
        NativeMethods.AddExtendedStyle(_hwnd, NativeMethods.WsExNoActivate);
        SetDynamicClickThrough(true);
    }

    private IntPtr WindowMessageHook(IntPtr hwnd, int message, IntPtr wParam, IntPtr lParam, ref bool handled)
    {
        if (message == NativeMethods.WmMouseActivate)
        {
            handled = true;
            return new IntPtr(NativeMethods.MaNoActivate);
        }
        return IntPtr.Zero;
    }

    private async Task InitializeAsync()
    {
        if (_initializing || _bridgeInitialized || _disposed) return;
        _initializing = true;
        try
        {
            if (_forceInitFailure || (_failInitOnce && !_initFailureInjected))
            {
                _initFailureInjected = true;
                throw new InvalidOperationException("隔离测试注入图形初始化失败");
            }
            _userSettings = new UserSettingsStore(_preferences.HomeDirectory, _resourceDirectory);
            _userSettings.Prepare();
            var environment = await CoreWebView2Environment.CreateAsync(null, _userDataDirectory);
            await _webView.EnsureCoreWebView2Async(environment);
            var core = _webView.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreDefaultScriptDialogsEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsBuiltInErrorPageEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsWebMessageEnabled = true;
            core.SetVirtualHostNameToFolderMapping(
                "app.wanzhou.local", _resourceDirectory, CoreWebView2HostResourceAccessKind.DenyCors);
            if (!_eventsRegistered)
            {
                core.NavigationStarting += OnNavigationStarting;
                core.NavigationCompleted += async (_, args) => await OnNavigationCompletedAsync(args);
                core.NewWindowRequested += (_, args) => args.Handled = true;
                core.PermissionRequested += (_, args) => args.State = CoreWebView2PermissionState.Deny;
                core.WebMessageReceived += OnWebMessageReceived;
                core.ProcessFailed += (_, args) => HandleWebViewProcessFailure(args.ProcessFailedKind.ToString());
                _eventsRegistered = true;
            }
            _bridgeInitialized = true;
            _state = HostState.Loading;
            _retryItem.Visible = false;
#if WIN002_TEST
            if (_hostCheck)
            {
                _ = RunHostCheckAsync();
                return;
            }
            if (_characterCheck || _restartCheck)
            {
                _ = RunCharacterCheckAsync();
                return;
            }
#endif
            if (_pendingFolder is not null)
            {
                var pending = _pendingFolder;
                _pendingFolder = null;
                LoadModel(pending);
                return;
            }
            string? path = _modelArgument ?? _preferences.ModelDirectory;
            if (path is not null)
            {
                try { LoadModel(ModelFolder.Open(path)); }
                catch (Exception error)
                {
                    SetStatus("请重新选择模型文件夹");
                    ChooseModel(error.Message);
                }
            }
            else ChooseModel();
        }
        catch (Exception error)
        {
            string message = "图形环境初始化失败：" + error.Message;
#if WIN002_TEST
            if (_hostCheck || _characterCheck || _restartCheck)
            {
                if (_recoverInit && !_forceInitFailure)
                {
                    Console.WriteLine("EXPECTED 首次图形初始化失败，准备执行隔离重试");
                    _ = RetryInitializationAsync();
                }
                else FinishHostCheck(false, message);
            }
            else
#endif
            {
                _state = HostState.Failed;
                _lastError = message;
                SetStatus("图形环境初始化失败，请重试");
                _statusItem.ToolTipText = message;
                _retryItem.Visible = true;
            }
        }
        finally { _initializing = false; }
    }

    private async Task RetryInitializationAsync()
    {
        await Task.Delay(150);
        if (!_disposed) await InitializeAsync();
    }

    private void OnNavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs args)
    {
        if (!string.Equals(args.Uri, StageUri, StringComparison.Ordinal))
        {
            args.Cancel = true;
            _blockedNavigations++;
            return;
        }
        _navigationId = args.NavigationId;
        _navigationGeneration = _generation;
    }

    private async Task OnNavigationCompletedAsync(CoreWebView2NavigationCompletedEventArgs args)
    {
        if (args.NavigationId != _navigationId || _navigationGeneration != _generation) return;
        if (!args.IsSuccess)
        {
#if WIN002_TEST
            if (_hostCheck) FinishHostCheck(false, "渲染页面载入失败 " + args.WebErrorStatus);
            else
#endif
            Fail("渲染页面载入失败 " + args.WebErrorStatus);
            return;
        }
        int generation = _navigationGeneration;
        try
        {
#if WIN002_TEST
            if (_hostCheck)
            {
                await RunHostSurfaceAsync();
                return;
            }
#endif
            if (_userSettings is null) throw new InvalidDataException("用户配置尚未初始化。");
            var settings = _userSettings.ReadStart();
            if (generation != _generation || _state != HostState.Loading) return;
            await _webView.CoreWebView2.ExecuteScriptAsync(BuildStartScript(generation, settings.Current, settings.Backup));
        }
        catch (Exception error)
        {
#if WIN002_TEST
            if (_hostCheck) FinishHostCheck(false, error.Message);
            else
#endif
            FailForGeneration(generation, "渲染启动失败：" + error.Message);
        }
    }

    private static string BuildStartScript(int generation, string current, string backup) => $$"""
        (() => {
          const generation={{generation}};
          if (window.__wanzhouWindowsStarted===generation) return;
          window.__wanzhouWindowsStarted=generation;
          const pending=new Map();
          let next=0;
          const post=message=>window.chrome.webview.postMessage(message);
          window.chrome.webview.addEventListener('message',event=>{
            const m=event.data;
            if(!m||m.bridge!=='wanzhou-response'||m.generation!==generation)return;
            const request=pending.get(m.id);
            if(!request)return;
            pending.delete(m.id);
            clearTimeout(request.timer);
            if(m.ok)request.resolve(m.value);
            else request.reject(new Error(m.error||'原生请求失败'));
          });
          function read(name){
            return new Promise((resolve,reject)=>{
              const id=++next;
              const timer=setTimeout(()=>{pending.delete(id);reject(new Error('素材请求超时'));},30000);
              pending.set(id,{resolve,reject,timer});
              post({bridge:'wanzhou-request',generation,id,name});
            });
          }
          const notify=message=>post({bridge:'wanzhou-notify',generation,message});
          window.addEventListener('error',event=>notify({error:event.message||'绘制失败'}));
          document.addEventListener('pointerdown',event=>{
            if(event.button!==0)return;
            event.preventDefault();
            post({bridge:'wanzhou-input',generation,input:'down',x:event.clientX/innerWidth,y:event.clientY/innerHeight});
          });
          document.addEventListener('contextmenu',event=>{
            event.preventDefault();
            post({bridge:'wanzhou-input',generation,input:'menu'});
          });
          document.addEventListener('wheel',event=>{
            event.preventDefault();
            post({bridge:'wanzhou-input',generation,input:'wheel',delta:event.deltaY});
          },{passive:false});
          const current=JSON.parse({{JsonSerializer.Serialize(current)}});
          const backup=JSON.parse({{JsonSerializer.Serialize(backup)}});
          Promise.resolve(startPet(read,current,backup,notify))
            .catch(error=>notify({error:String(error)}));
        })()
        """;

    private void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (!string.Equals(args.Source, StageUri, StringComparison.Ordinal)) return;
        string json = args.WebMessageAsJson;
        if (json.Length > 65536) return;
        try
        {
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            if (!root.TryGetProperty("bridge", out var bridge)) return;
            int generation = root.GetProperty("generation").GetInt32();
            if (generation != _generation) return;
            switch (bridge.GetString())
            {
                case "wanzhou-request":
                    _ = RespondToReadAsync(generation, root.GetProperty("id").GetInt64(), root.GetProperty("name").GetString());
                    break;
                case "wanzhou-notify":
                    OnNotification(generation, root.GetProperty("message").Clone());
                    break;
                case "wanzhou-input":
                    if (_ready) OnInput(root);
                    break;
            }
        }
        catch (Exception error) when (error is JsonException or InvalidOperationException or FormatException or OverflowException
            or KeyNotFoundException or ArgumentException or NotSupportedException)
        {
        }
    }

    private async Task RespondToReadAsync(int generation, long id, string? name)
    {
        var folder = _folder;
        var cancellation = _loadCancellation;
        bool ok = false;
        string? value = null;
        string? error = null;
        int byteCount = 0;
        try
        {
            if (folder is null || name is null) throw new InvalidDataException("读取请求无效。");
            value = await Task.Run(() => folder.ReadBase64(name, out byteCount), cancellation?.Token ?? CancellationToken.None);
            ok = true;
        }
        catch (InvalidDataException exception) { error = exception.Message; }
        catch (OperationCanceledException) { return; }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            error = "素材读取失败，请重新选择目录。";
        }
        if (generation != _generation || folder != _folder || _disposed || cancellation?.IsCancellationRequested == true) return;
#if WIN002_TEST
        if (ok && name is not null) RecordAssetRead(name, byteCount);
#endif
        string response = JsonSerializer.Serialize(new
        {
            bridge = "wanzhou-response", generation, id, ok, value, error
        });
        try { _webView.CoreWebView2.PostWebMessageAsJson(response); }
        catch (Exception exception) when (exception is InvalidOperationException or COMException)
        {
            FailForGeneration(generation, "消息桥发送失败：" + exception.Message);
        }
    }

    private void OnNotification(int generation, JsonElement message)
    {
        if (generation != _generation || _state == HostState.Failed || _state == HostState.Exiting) return;
        if (message.TryGetProperty("error", out var error))
        {
            Fail(error.GetString() ?? "渲染失败");
            return;
        }
        if (_state != HostState.Loading || _folder is null || !message.TryGetProperty("ready", out var ready) || !ready.GetBoolean() ||
            !message.TryGetProperty("controls", out var controls) || controls.ValueKind != JsonValueKind.Object) return;
        _state = HostState.Ready;
        _strokeQueue.Clear();
        _failedFolder = null;
        _lastError = "";
        _retryItem.Visible = false;
        _statusItem.Text = "小挽昼已就绪";
        _preferences.ModelDirectory = _folder!.Root;
        try { _preferences.Save(); }
        catch (Exception saveError) when (saveError is IOException or UnauthorizedAccessException)
        {
            _statusItem.Text = "已出画，但无法保存模型目录";
        }
        _readyFaces = message.TryGetProperty("faces", out var faces) && faces.ValueKind == JsonValueKind.Array
            ? faces.Clone() : null;
        string fallback = message.TryGetProperty("fallback", out var fallbackValue) ? fallbackValue.GetString() ?? "" : "";
        if (fallback.Length == 0)
        {
            try { _userSettings?.AcceptCurrent(); }
            catch (Exception saveError) when (saveError is IOException or UnauthorizedAccessException)
            {
                _statusItem.Text = "已出画，但最近配置备份不可写";
                _statusItem.ToolTipText = saveError.Message;
            }
        }
        else if (_characterCheck || _restartCheck) Console.WriteLine("PASS 冷启动使用最近可用配置回退");
        if (_userSettings is not null)
        {
            var pair = _userSettings.ReadStart();
            _activeConfiguration = fallback.Length == 0 ? pair.Current : pair.Backup != "{}" ? pair.Backup : File.ReadAllText(Path.Combine(_resourceDirectory, "settings.json"));
        }
        BuildPetMenu(controls.Clone());
        ApplyDailyAppearance(false);
        _styleInitialized = false;
        SyncDailyActivity();
#if WIN002_TEST
        _characterReady?.TrySetResult(true);
#endif
    }

    private void BuildPetMenu(JsonElement controls)
    {
        _petMenu.Items.Clear();
        string shortcutId = "S04";
        if (controls.TryGetProperty("shortcut", out var shortcut) && shortcut.ValueKind == JsonValueKind.Object &&
            shortcut.TryGetProperty("id", out var idElement) && idElement.ValueKind == JsonValueKind.String)
            shortcutId = idElement.GetString() ?? "S04";
        _shortcutTitle = "坐盾";
        if (shortcut.ValueKind == JsonValueKind.Object && shortcut.TryGetProperty("title", out var shortcutTitle) &&
            shortcutTitle.ValueKind == JsonValueKind.String)
            _shortcutTitle = shortcutTitle.GetString() ?? "坐盾";
        _shortcutRelease = "起身收盾";
        if (shortcut.ValueKind == JsonValueKind.Object && shortcut.TryGetProperty("release", out var release) &&
            release.ValueKind == JsonValueKind.String)
            _shortcutRelease = release.GetString() ?? "起身收盾";
        _shortcutItem = new WinForms.ToolStripMenuItem(_shortcutTitle) { Tag = shortcutId, ToolTipText = _shortcutRelease };
        _shortcutItem.Click += async (_, _) => await PerformActionAsync(shortcutId);
        _petMenu.Items.Add(_shortcutItem);
        AddActionItem(_petMenu.Items, "回到待机", "T02");
        var actions = new WinForms.ToolStripMenuItem("动作");
        _petMenu.Items.Add(actions);
        if (controls.TryGetProperty("items", out var items) && items.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in items.EnumerateArray())
            {
                if (!item.TryGetProperty("id", out var actionId) || actionId.ValueKind != JsonValueKind.String ||
                    !item.TryGetProperty("title", out var titleElement) || titleElement.ValueKind != JsonValueKind.String) continue;
                string? id = actionId.GetString();
                string? title = titleElement.GetString();
                if (id is not null && title is not null) AddActionItem(actions.DropDownItems, title, id);
            }
        }
        AppendDailyMenuItems();
    }

    private void AddActionItem(WinForms.ToolStripItemCollection items, string title, string id)
    {
        var item = new WinForms.ToolStripMenuItem(title) { Tag = id };
        item.Click += async (_, _) => await PerformActionAsync(id);
        items.Add(item);
    }

    private async Task PerformActionAsync(string id)
    {
        if (!_ready) return;
        if (_userPaused)
        {
            _userPaused = false;
            SyncDailyActivity();
        }
        string argument = JsonSerializer.Serialize(id);
        await ExecuteSafeAsync($"window.petAction?.({argument})");
    }

    internal async Task<PetStatus?> GetStatusAsync()
    {
        if (!_ready || _disposed) return null;
        try
        {
            string json = await _webView.CoreWebView2.ExecuteScriptAsync("window.petStatus?.()")
                .WaitAsync(TimeSpan.FromSeconds(3));
            return JsonSerializer.Deserialize<PetStatus>(json);
        }
        catch (Exception error) when (error is InvalidOperationException or TimeoutException or COMException or JsonException)
        {
            return null;
        }
    }

    private void OnInput(JsonElement message)
    {
        switch (message.GetProperty("input").GetString())
        {
            case "menu" when !_pressed:
                _petMenu.Show(WinForms.Cursor.Position);
                break;
            case "down" when !_pressed:
                double x = message.GetProperty("x").GetDouble();
                double y = message.GetProperty("y").GetDouble();
                if (!(x >= 0 && x < 1 && y >= 0 && y < 1) || !NativeMethods.GetWindowRect(_hwnd, out _pressWindow)) return;
                int width = _pressWindow.Right - _pressWindow.Left, height = _pressWindow.Bottom - _pressWindow.Top;
                if (width <= 0 || height <= 0) return;
                _pressCursor = new NativeMethods.Point
                {
                    X = _pressWindow.Left + (int)Math.Round(x * width),
                    Y = _pressWindow.Top + (int)Math.Round(y * height)
                };
                _pressed = true;
                _strokeQueue.Clear();
                _moved = false;
                SetDynamicClickThrough(false);
                _pointerTimer.Start();
                break;
            case "wheel" when !_pressed:
                if (_characterCheck) Console.WriteLine("WHEEL 页面收到事件");
                if (NativeMethods.GetCursorPos(out var cursor) && NativeMethods.GetWindowRect(_hwnd, out var rect))
                    QueueDailyWheel(message.GetProperty("delta").GetDouble(),
                        (double)(cursor.X - rect.Left) / (rect.Right - rect.Left),
                        (double)(cursor.Y - rect.Top) / (rect.Bottom - rect.Top), "页面");
                break;
        }
    }

    private async Task PointerTickAsync()
    {
        if (_disposed) return;
        if (_pressed)
        {
            await UpdateDragAsync();
            return;
        }
        if (!_ready || !IsVisible || _sampling || _dailyHidden || _asleep || _fullThrough)
        {
            if (!_ready || !IsVisible || _dailyHidden || _asleep || _fullThrough) SetDynamicClickThrough(true);
            return;
        }
        if (!NativeMethods.GetCursorPos(out var cursor) || !NativeMethods.GetWindowRect(_hwnd, out var rect)) return;
        int width = rect.Right - rect.Left, height = rect.Bottom - rect.Top;
        if (width <= 0 || height <= 0 || cursor.X < rect.Left || cursor.X >= rect.Right ||
            cursor.Y < rect.Top || cursor.Y >= rect.Bottom)
        {
            SetDynamicClickThrough(true);
            return;
        }
        if (NativeMethods.IsMouseButtonDown()) return;
        _sampling = true;
        int generation = _generation;
        try
        {
            double x = (double)(cursor.X - rect.Left) / width;
            double y = (double)(cursor.Y - rect.Top) / height;
            string sx = x.ToString("R", CultureInfo.InvariantCulture);
            string sy = y.ToString("R", CultureInfo.InvariantCulture);
            bool hit = await EvaluateAsync($"window.petHitTest?.({sx},{sy}) === true");
            if (generation != _generation || !_ready || !IsVisible || _pressed || NativeMethods.IsMouseButtonDown()) return;
            if (!NativeMethods.GetCursorPos(out var current) || !NativeMethods.GetWindowRect(_hwnd, out var currentRect)) return;
            if (current.X != cursor.X || current.Y != cursor.Y || !currentRect.Equals(rect)) return;
            SetDynamicClickThrough(!hit);
        }
        catch (Exception error) when (error is InvalidOperationException or TimeoutException or COMException or JsonException)
        {
            if (generation == _generation && _ready) SetDynamicClickThrough(true);
        }
        finally
        {
            if (generation == _generation) _sampling = false;
        }
    }

    private async Task UpdateDragAsync()
    {
        if (!_ready || !NativeMethods.GetCursorPos(out var cursor))
        {
            _pressed = false;
            return;
        }
        if (NativeMethods.IsLeftButtonDown())
        {
            MoveDraggedWindow(cursor);
            return;
        }
        bool moved = MoveDraggedWindow(cursor);
        _pressed = false;
        _moved = false;
        if (moved) SavePosition();
        else if (NativeMethods.GetWindowRect(_hwnd, out var rect) && rect.Right > rect.Left && rect.Bottom > rect.Top)
        {
            double x = (double)(cursor.X - rect.Left) / (rect.Right - rect.Left);
            double y = (double)(cursor.Y - rect.Top) / (rect.Bottom - rect.Top);
            string sx = x.ToString("R", CultureInfo.InvariantCulture);
            string sy = y.ToString("R", CultureInfo.InvariantCulture);
            await ExecuteSafeAsync($"window.petPat?.({sx},{sy})");
        }
    }

    private bool MoveDraggedWindow(NativeMethods.Point cursor)
    {
        int dx = cursor.X - _pressCursor.X, dy = cursor.Y - _pressCursor.Y;
        if (!_moved && dx * dx + dy * dy < 25) return _moved;
        _moved = true;
        NativeMethods.SetWindowPos(_hwnd, IntPtr.Zero, _pressWindow.Left + dx, _pressWindow.Top + dy,
            0, 0, NativeMethods.SwpNoSize | NativeMethods.SwpNoZOrder | NativeMethods.SwpNoActivate);
        return true;
    }

    private void SetDynamicClickThrough(bool value)
    {
        if (_fullThrough || _dailyHidden || _asleep) value = true;
        if (_hwnd == IntPtr.Zero || (_clickThrough == value && _styleInitialized)) return;
        _clickThrough = value;
        NativeMethods.SetClickThrough(_hwnd, value);
        _styleInitialized = true;
    }

#if WIN002_TEST
    internal void QueueModelForColdStartTest(ModelFolder folder)
    {
        if (_webView.CoreWebView2 is not null) throw new InvalidOperationException("冷启动排队测试必须在初始化前执行");
        LoadModel(folder);
    }
#endif

    private void LoadModel(ModelFolder folder)
    {
        if (_disposed || _state == HostState.Exiting) return;
        if (_webView.CoreWebView2 is null)
        {
            _pendingFolder = folder;
            SetStatus("等待图形环境就绪");
            return;
        }
        try
        {
            _pendingFolder = null;
            _loadCancellation?.Cancel();
            _loadCancellation?.Dispose();
            _loadCancellation = new CancellationTokenSource();
            _generation++;
            _state = HostState.Loading;
            _pressed = false;
            _sampling = false;
            _retryItem.Visible = false;
            _lastError = "";
            _folder = folder;
            _statusItem.Text = "正在载入小挽昼";
            _statusItem.ToolTipText = null;
            _pointerTimer.Stop();
            SetDynamicClickThrough(true);
            Show();
            _webView.CoreWebView2.Navigate(StageUri);
            _ = LoadTimeoutAsync(_generation, _loadCancellation.Token);
        }
        catch (Exception error)
        {
            Fail("模型载入失败：" + error.Message);
        }
    }

    private async Task LoadTimeoutAsync(int generation, CancellationToken token)
    {
        try { await Task.Delay(35000, token); }
        catch (OperationCanceledException) { return; }
        if (generation == _generation && _state == HostState.Loading && !_disposed)
            Fail("启动超时，请检查素材与图形环境。");
    }

    private void RetryLoad()
    {
        if (!_bridgeInitialized)
        {
            _ = InitializeAsync();
            return;
        }
        var folder = _failedFolder;
        if (folder is null) ChooseModel();
        else LoadModel(folder);
    }

    private void FailForGeneration(int generation, string message)
    {
        if (generation == _generation) Fail(message);
    }

    internal void ChooseModel(string? initialError = null)
    {
        if (_selecting || _disposed) return;
        _selecting = true;
        try
        {
            string? error = initialError;
            while (true)
            {
                if (error is not null)
                {
                    var answer = WinForms.MessageBox.Show(error + "\n\n是否重新选择模型文件夹？", "小挽昼",
                        WinForms.MessageBoxButtons.RetryCancel, WinForms.MessageBoxIcon.Warning);
                    if (answer != WinForms.DialogResult.Retry) return;
                }
                var dialog = new Microsoft.Win32.OpenFolderDialog
                {
                    Title = "选择自备的原版「德蕾琪娜」文件夹，或包含它的上级目录。文件只在本机读取。",
                    Multiselect = false,
                    ShowHiddenItems = true
                };
                if (dialog.ShowDialog() != true) return;
                try
                {
                    LoadModel(ModelFolder.Open(dialog.FolderName));
                    return;
                }
                catch (Exception exception)
                {
                    error = exception.Message;
                }
            }
        }
        finally { _selecting = false; }
    }

    internal void FindPet()
    {
        if (_disposed) return;
        if (!_ready)
        {
            ChooseModel();
            return;
        }
        _dailyHidden = false;
        _fullThrough = false;
        _asleep = false;
        WindowState = WindowState.Normal;
        ResetPosition();
        Show();
        _styleInitialized = false;
        SyncDailyActivity();
        _ = SaveRecoveredPositionAsync();
    }

    private async Task SaveRecoveredPositionAsync()
    {
        await Dispatcher.InvokeAsync(() => { }, System.Windows.Threading.DispatcherPriority.Render);
        if (_ready && IsVisible && WindowState == WindowState.Normal) SavePosition();
    }

    private void Fail(string message)
    {
        if (_disposed || _state == HostState.Exiting) return;
        _loadCancellation?.Cancel();
        _generation++;
        _state = HostState.Failed;
        _strokeQueue.Clear();
        _lastError = message;
        _failedFolder = _folder;
        _folder = null;
        _pressed = false;
        _sampling = false;
        _pointerTimer.Stop();
        SetDynamicClickThrough(true);
        try { _webView.CoreWebView2?.Stop(); }
        catch (Exception error) when (error is InvalidOperationException or COMException) { }
        Hide();
        SetStatus("载入失败，请重试或重选模型");
        _statusItem.ToolTipText = message;
        _retryItem.Visible = _failedFolder is not null;
#if WIN002_TEST
        _characterReady?.TrySetException(new InvalidOperationException(message));
#endif
        ScheduleLimitedRetry();
    }

    private void SetStatus(string text) => _statusItem.Text = text;

    internal int? HostCheckExitCode { get; private set; }

    private async Task<bool> EvaluateAsync(string script)
    {
        string json = await _webView.CoreWebView2.ExecuteScriptAsync(script).WaitAsync(TimeSpan.FromSeconds(3));
        return JsonSerializer.Deserialize<bool>(json);
    }

    private async Task ExecuteSafeAsync(string script)
    {
        if (!_ready || _disposed) return;
        try { await _webView.CoreWebView2.ExecuteScriptAsync(script).WaitAsync(TimeSpan.FromSeconds(3)); }
        catch (Exception error) when (error is InvalidOperationException or TimeoutException or COMException) { }
    }

    private void RestoreOrResetPosition()
    {
        double height = _preferences.Height ?? 0;
        double width = _preferences.Width ?? 0;
        double left = _preferences.Left ?? 0;
        double top = _preferences.Top ?? 0;
        bool valid = height >= 190 && height <= 10000 && width >= 190 && width <= 10000 &&
            new[] { height, width, left, top }.All(double.IsFinite) &&
            FrameIntersectsScreen(left, top, width, height, SystemParameters.VirtualScreenLeft,
                SystemParameters.VirtualScreenTop, SystemParameters.VirtualScreenWidth, SystemParameters.VirtualScreenHeight);
        if (valid)
        {
            Width = width;
            Height = height;
            Left = left;
            Top = top;
        }
        else ResetPosition();
    }

    internal static bool FrameIntersectsScreen(double left, double top, double width, double height,
        double screenLeft, double screenTop, double screenWidth, double screenHeight) =>
        left < screenLeft + screenWidth && left + width > screenLeft &&
        top < screenTop + screenHeight && top + height > screenTop;

    private void ResetPosition() => SetInitialPosition();

    private void SavePosition()
    {
        if (!_ready || _disposed || WindowState == WindowState.Minimized || _hwnd == IntPtr.Zero ||
            !NativeMethods.IsWindow(_hwnd) || !NativeMethods.GetWindowRect(_hwnd, out var rect)) return;
        int width = rect.Right - rect.Left, height = rect.Bottom - rect.Top;
        if (width < 100 || height < 100) return;
        var dpi = System.Windows.Media.VisualTreeHelper.GetDpi(this);
        double left = rect.Left / dpi.DpiScaleX + _marginLeft;
        double top = rect.Top / dpi.DpiScaleY + _marginTop;
        double logicalWidth = width / dpi.DpiScaleX - _marginLeft - _marginRight;
        double logicalHeight = height / dpi.DpiScaleY - _marginTop - _marginBottom;
        if (!FrameIntersectsScreen(left, top, logicalWidth, logicalHeight, SystemParameters.VirtualScreenLeft,
                SystemParameters.VirtualScreenTop, SystemParameters.VirtualScreenWidth, SystemParameters.VirtualScreenHeight)) return;
        _preferences.Left = left;
        _preferences.Top = top;
        _preferences.Width = logicalWidth;
        _preferences.Height = logicalHeight;
        try { _preferences.Save(); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
    }

    internal void DisposeHost()
    {
        if (_disposed) return;
        _disposed = true;
        _state = HostState.Exiting;
        _testInputCancellation.Cancel();
        _pointerTimer.Stop();
        SystemEvents.UserPreferenceChanged -= OnUserPreferenceChanged;
        _source?.RemoveHook(WindowMessageHook);
        _tray.Visible = false;
        _tray.Dispose();
        _trayMenu.Dispose();
        _petMenu.Dispose();
#if WIN002_TEST
        _characterReady?.TrySetCanceled();
#endif
        _webView.Dispose();
        _loadCancellation?.Cancel();
        _loadCancellation?.Dispose();
        _testInputCancellation.Dispose();
        DisposeDaily();
    }
}
