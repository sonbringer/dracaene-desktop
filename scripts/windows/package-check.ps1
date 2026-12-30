param(
    [Parameter(Mandatory = $true)][string]$Package,
    [Parameter(Mandatory = $true)][string]$Model,
    [string]$EvidenceDirectory = "",
    [switch]$KeepLocalCapture,
    [switch]$DiagnosticModelArgument,
    [switch]$SkipProductionInput
)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$ErrorActionPreference = "Stop"
Write-Host "NOTICE 生产包验收将使用隔离窗口；请暂时不要操作鼠标"
$Root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
$Model = [System.IO.Path]::GetFullPath($Model)
if (-not [System.IO.Directory]::Exists($Model)) { throw "原版模型目录不存在" }
$previousPetHome = [Environment]::GetEnvironmentVariable("WANZHOU_PET_HOME", "Process")
$Work = Join-Path $env:TEMP ("WanzhouPet package trial 中文 " + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $Work | Out-Null
$TrialHome = Join-Path $Work "profile"
$Evidence = if ($EvidenceDirectory) { [System.IO.Path]::GetFullPath($EvidenceDirectory) } else { $Work }
$script:lines = @()
$script:trials = @()
function Log([string]$Text) {
    $script:lines += $Text
    Write-Host $Text
}
Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class WanzhouTrialNative {
  public delegate bool EnumProc(IntPtr hwnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc callback, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hwnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hwnd, uint message, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x,int y,int cx,int cy,uint flags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT point);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT point);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hwnd,uint flags);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int key);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentProcessId();
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hwnd,uint message,IntPtr wParam,IntPtr lParam);
  [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr hwnd,int id);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hwnd, int index);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int count);
  [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint count, INPUT[] inputs, int size);
  public static bool AnyMouseButtonDown() {
    foreach (var key in new[]{1,2,4,5,6}) if ((GetAsyncKeyState(key) & 0x8000) != 0) return true;
    return false;
  }
  public static void SendRight(bool down) {
    var input = new INPUT { Type=0, Mouse=new MOUSEINPUT { Flags=down ? (uint)0x0008 : (uint)0x0010 } };
    if (SendInput(1, new[]{input}, Marshal.SizeOf<INPUT>()) != 1) throw new InvalidOperationException("SendInput right failed");
  }
  public static void SendLeft(bool down) {
    var input = new INPUT { Type=0, Mouse=new MOUSEINPUT { Flags=down ? (uint)0x0002 : (uint)0x0004 } };
    if (SendInput(1, new[]{input}, Marshal.SizeOf<INPUT>()) != 1) throw new InvalidOperationException("SendInput left failed");
  }
  public static void ClickLeft() {
    bool down = false;
    try { SendLeft(true); down = true; Thread.Sleep(60); }
    finally { if (down) SendLeft(false); }
  }
  public static void ClickRight() {
    bool down = false;
    try { SendRight(true); down = true; Thread.Sleep(60); }
    finally { if (down) SendRight(false); }
    for (var i=0;i<20 && (GetAsyncKeyState(2)&0x8000)!=0;i++) Thread.Sleep(25);
  }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int X,Y; public uint MouseData,Flags,Time; public UIntPtr Extra; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUT {
    [FieldOffset(0)] public uint Type;
    [FieldOffset(8)] public MOUSEINPUT Mouse;
    [FieldOffset(8)] public KEYBOARDINPUT Key;
  }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBOARDINPUT { public ushort Key,Scan; public uint Flags,Time; public UIntPtr Extra; }
  public static void SendShiftF10() {
    var events = new[] {
      new INPUT { Type=1, Key=new KEYBOARDINPUT { Key=0x10 } },
      new INPUT { Type=1, Key=new KEYBOARDINPUT { Key=0x79 } },
      new INPUT { Type=1, Key=new KEYBOARDINPUT { Key=0x79, Flags=2 } },
      new INPUT { Type=1, Key=new KEYBOARDINPUT { Key=0x10, Flags=2 } }
    };
    if (SendInput(4, events, Marshal.SizeOf<INPUT>()) != 4) throw new InvalidOperationException("Shift+F10 input failed");
  }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left,Top,Right,Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X,Y; }
}
'@
[void][WanzhouTrialNative]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$script:NativePid = [WanzhouTrialNative]::GetCurrentProcessId()
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
function Find-UiaElement([string]$Name) {
    $condition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, $Name)
    return [System.Windows.Automation.AutomationElement]::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Subtree, $condition)
}
function Find-UiaElements([string]$Name) {
    $condition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, $Name)
    return @([System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Subtree, $condition))
}
function Get-OnlyVisible($Elements, [string]$Purpose) {
    $visible = @($Elements | Where-Object { $null -ne $_ -and -not $_.Current.IsOffscreen -and $_.Current.IsEnabled })
    if ($visible.Count -ne 1) { throw "$Purpose 需要唯一可见可用控件，实际 $($visible.Count) 个" }
    return $visible[0]
}
function Get-TrialTrayIcon($Process) {
    $Process.Refresh()
    if ($Process.HasExited -or $Process.MainWindowHandle -eq 0) { throw "本次角色进程或窗口不存在，拒绝托盘输入" }
    for ($i = 0; $i -lt 30; $i++) {
        $icons = @(Find-UiaElements "小挽昼" | Where-Object { $_.Current.ClassName -eq "SystemTray.NormalButton" -and -not $_.Current.IsOffscreen })
        if ($icons.Count -gt 1) { throw "存在多个可见小挽昼通知图标，请人工复验" }
        if ($icons.Count -eq 1) {
            $owner = Get-Process -Id $icons[0].Current.ProcessId -ErrorAction Stop
            if ($owner.ProcessName -ne "explorer") { throw "托盘图标不属于系统通知区域" }
            Log "UIA 本次唯一可见托盘图标 nativePid=$($owner.Id) handle=$($icons[0].Current.NativeWindowHandle)"
            return $icons[0]
        }
        Start-Sleep -Milliseconds 150
    }
    throw "找不到本次唯一可见的小挽昼通知图标"
}
function Open-TrialTrayMenu($Process) {
    $chevrons = @(Find-UiaElements "显示隐藏的图标") + @(Find-UiaElements "Show hidden icons")
    $chevrons = @($chevrons | Where-Object { $null -ne $_ -and -not $_.Current.IsOffscreen })
    if ($chevrons.Count -gt 1) { throw "通知区域展开按钮不唯一" }
    if ($chevrons.Count -eq 1) { $chevrons[0].GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke() }
    $icon = Get-TrialTrayIcon $Process
    $bounds = $icon.Current.BoundingRectangle
    if ($bounds.Width -le 0 -or $bounds.Height -le 0) { throw "托盘图标没有可点击范围" }
    Click-At ([int]($bounds.Left + $bounds.Width / 2)) ([int]($bounds.Top + $bounds.Height / 2)) ([IntPtr]::Zero) $icon.Current.ProcessId $true
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 100
        $menus = @(Get-TrialWindows $Process.Id | Where-Object { $_.Visible -and $_.Class -like "WindowsForms10*" -and $_.Handle -ne $Process.MainWindowHandle })
        if ($menus.Count -gt 1) { throw "本次进程有多个可见托盘菜单，已停止输入" }
        if ($menus.Count -eq 1) { return $menus[0] }
    }
    throw "本次进程的唯一托盘菜单未出现"
}
function Invoke-TrialMenuItem($Process, $Menu, [string]$Name) {
    $element = [System.Windows.Automation.AutomationElement]::FromHandle($Menu.Handle)
    $condition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, $Name)
    $item = Get-OnlyVisible @($element.FindAll([System.Windows.Automation.TreeScope]::Subtree, $condition)) "托盘项目 $Name"
    $bounds = $item.Current.BoundingRectangle
    if ($bounds.Width -le 0 -or $bounds.Height -le 0) { throw "托盘目标项没有可点击范围" }
    Click-At ([int]($bounds.Left + $bounds.Width / 2)) ([int]($bounds.Top + $bounds.Height / 2)) $Menu.Handle $Process.Id
}
function Wait-TrialDialog($Process) {
    for ($i = 0; $i -lt 50; $i++) {
        Start-Sleep -Milliseconds 100
        $dialogs = @(Get-TrialWindows $Process.Id | Where-Object { $_.Class -eq "#32770" -and $_.Visible })
        if ($dialogs.Count -gt 1) { throw "本次进程有多个可见目录框，请人工复验" }
        if ($dialogs.Count -eq 1) { return $dialogs[0] }
    }
    throw "本次进程的唯一目录框未出现"
}
function Set-ModelFolderDialog($Process, $Dialog) {
    $dialogElement = [System.Windows.Automation.AutomationElement]::FromHandle($Dialog.Handle)
    $editCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
    $comboCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::ComboBox)
    $fieldsCondition = [System.Windows.Automation.OrCondition]::new($editCondition, $comboCondition)
    $field = $null
    $valuePattern = $null
    for ($i = 0; $i -lt 50 -and $null -eq $field; $i++) {
        $fields = @($dialogElement.FindAll([System.Windows.Automation.TreeScope]::Subtree, $fieldsCondition))
        $candidates = @()
        foreach ($entry in $fields) {
            $supported = $false
            if (-not $entry.Current.IsOffscreen -and $entry.Current.IsEnabled -and $entry.Current.IsKeyboardFocusable -and $entry.Current.Name -in @("文件夹:", "文件夹", "Folder:", "Folder")) {
                try {
                    $pattern = $entry.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
                    $supported = -not $pattern.Current.IsReadOnly
                    if ($supported) { $candidates += @($entry) }
                } catch [System.InvalidOperationException] { }
            }
            Log "DIALOG_FIELD name=$($entry.Current.Name) type=$($entry.Current.ControlType.ProgrammaticName) offscreen=$($entry.Current.IsOffscreen) writablePath=$supported"
        }
        if ($candidates.Count -gt 1) { throw "目录框有多个可写路径控件，拒绝不确定写入" }
        if ($candidates.Count -eq 1) {
            $field = $candidates[0]
            $valuePattern = $field.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
            break
        }
        Start-Sleep -Milliseconds 100
    }
    if ($null -eq $field -or $null -eq $valuePattern) { throw "目录框没有唯一可见、可写且支持 ValuePattern 的路径控件" }
    $field.SetFocus()
    $valuePattern.SetValue($Model)
    if ($valuePattern.Current.Value -ne $Model) { throw "目录字段写入后的值与预期不一致" }
    Log "DIALOG_FIELD 已写入并读回预期路径（内容不记录）"
    $buttons = @()
    $buttonType = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
    foreach ($name in @("选择文件夹", "打开", "确定", "Select Folder", "Open", "OK")) {
        $condition = [System.Windows.Automation.AndCondition]::new($buttonType, [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, $name))
        $buttons += @($dialogElement.FindAll([System.Windows.Automation.TreeScope]::Subtree, $condition))
    }
    $button = Get-OnlyVisible $buttons "目录框确认按钮"
    if ($button.Current.ProcessId -ne $Process.Id) { throw "目录框确认按钮不属于本次进程" }
    if ([WanzhouTrialNative]::AnyMouseButtonDown()) { throw "目录框确认前用户按键未松开" }
    $invoke = $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
    Log "DIALOG_CONFIRM name=$($button.Current.Name) pid=$($button.Current.ProcessId) invoke=True"
    $button.SetFocus()
    $invoke.Invoke()
    $closed = $false
    for ($i = 0; $i -lt 50; $i++) {
        Start-Sleep -Milliseconds 100
        if (@(Get-TrialWindows $Process.Id | Where-Object { $_.Handle -eq $Dialog.Handle -and $_.Visible }).Count -eq 0) { $closed = $true; break }
    }
    if (-not $closed -and $KeepLocalCapture) {
        $dialogRect = New-Object WanzhouTrialNative+RECT
        [void][WanzhouTrialNative]::GetWindowRect($Dialog.Handle, [ref]$dialogRect)
        $dialogBitmap = [System.Drawing.Bitmap]::new($dialogRect.Right - $dialogRect.Left, $dialogRect.Bottom - $dialogRect.Top)
        $dialogGraphics = [System.Drawing.Graphics]::FromImage($dialogBitmap)
        try { $dialogGraphics.CopyFromScreen($dialogRect.Left, $dialogRect.Top, 0, 0, $dialogBitmap.Size); $dialogBitmap.Save((Join-Path $Work "dialog.png")) }
        finally { $dialogGraphics.Dispose(); $dialogBitmap.Dispose() }
    }
    if (-not $closed) { throw "目录确认后对话框未关闭" }
    Log "PASS 唯一可写目录控件写入、读回、确认和对话框关闭"
}
function Select-ModelFromTray($Process) {
    $menu = Open-TrialTrayMenu $Process
    Invoke-TrialMenuItem $Process $menu "选择模型文件夹…"
    $dialog = Wait-TrialDialog $Process
    Set-ModelFolderDialog $Process $dialog
    Log "PASS 取消后通过通知区域菜单及对话框 UIA 控件重新选择本机原版目录"
}
function Get-TargetWindowDescription([IntPtr]$Handle, [string]$Label) {
    $rect = New-Object WanzhouTrialNative+RECT
    if ($Handle -eq 0 -or -not [WanzhouTrialNative]::GetWindowRect($Handle, [ref]$rect)) { return "$Label=unavailable hwnd=$Handle" }
    $owner = 0
    [void][WanzhouTrialNative]::GetWindowThreadProcessId($Handle, [ref]$owner)
    $style = [WanzhouTrialNative]::GetWindowLong($Handle, -20)
    return "$Label hwnd=$Handle pid=$owner rect=$($rect.Left),$($rect.Top),$($rect.Right),$($rect.Bottom) exStyle=0x$($style.ToString('X8')) transparent=$([bool]($style -band 0x20))"
}
function Confirm-ClickTarget([int]$X, [int]$Y, [IntPtr]$ExpectedRoot, [int]$ExpectedPid, [string]$ExpectedTitle = "", $Probe = $null, [switch]$AllowTransition) {
    if ([WanzhouTrialNative]::AnyMouseButtonDown()) { throw "点击前用户按键未松开" }
    if (-not [WanzhouTrialNative]::SetCursorPos($X, $Y)) { throw "无法设置隔离测试光标" }
    $watch = [System.Diagnostics.Stopwatch]::StartNew()
    $stable = 0
    for ($i = 0; $i -lt 50; $i++) {
        $current = New-Object WanzhouTrialNative+POINT
        [void][WanzhouTrialNative]::GetCursorPos([ref]$current)
        if ($current.X -ne $X -or $current.Y -ne $Y) { throw "点击前光标被用户移动 expected=$X,$Y actual=$($current.X),$($current.Y)" }
        if ([WanzhouTrialNative]::AnyMouseButtonDown()) { throw "目标确认期间检测到鼠标按键，已中止" }
        $root = [WanzhouTrialNative]::GetAncestor([WanzhouTrialNative]::WindowFromPoint($current), 2)
        $pidValue = 0
        [void][WanzhouTrialNative]::GetWindowThreadProcessId($root, [ref]$pidValue)
        $matches = $pidValue -eq $ExpectedPid -and ($ExpectedRoot -eq 0 -or $root -eq $ExpectedRoot)
        $transition = $AllowTransition -and $null -ne $Probe -and $root -eq $Probe.Handle -and $pidValue -eq $script:NativePid
        if (-not $matches -and -not $transition) { throw "目标确认发现非本次角色或探针窗口，未发送输入" }
        if ($matches -and $ExpectedTitle) {
            $title = New-Object System.Text.StringBuilder 512
            [void][WanzhouTrialNative]::GetWindowText($root, $title, $title.Capacity)
            if ($title.ToString() -ne $ExpectedTitle) { throw "点击命中了非本轮探针标题" }
        }
        $stable = if ($matches) { $stable + 1 } else { 0 }
        $order = @()
        $callback = [WanzhouTrialNative+EnumProc]{
            param($hwnd, $unused)
            if ([WanzhouTrialNative]::IsWindowVisible($hwnd)) { $script:zOrder += @($hwnd) }
            return $true
        }
        $script:zOrder = @()
        [void][WanzhouTrialNative]::EnumWindows($callback, [IntPtr]::Zero)
        foreach ($handle in @($ExpectedRoot, $(if ($null -ne $Probe) { $Probe.Handle } else { [IntPtr]::Zero }))) {
            if ($handle -ne 0) { $order += [Array]::IndexOf($script:zOrder, $handle) }
        }
        Log "TARGET tMs=$($watch.ElapsedMilliseconds) point=$X,$Y expectedHwnd=$ExpectedRoot expectedPid=$ExpectedPid actualHwnd=$root actualPid=$pidValue stable=$stable zOrder=$($order -join ',') $(Get-TargetWindowDescription $root 'hit') $(if ($null -ne $Probe) { Get-TargetWindowDescription $Probe.Handle 'probe' })"
        if ($stable -ge 3) { return }
        Start-Sleep -Milliseconds 100
    }
    throw "目标窗口在 5 秒内未连续稳定，未发送输入"
}
function Click-At([int]$X, [int]$Y, [IntPtr]$ExpectedRoot, [int]$ExpectedPid, [bool]$Right = $false, [string]$ExpectedTitle = "", $Probe = $null, [switch]$AllowTransition) {
    Confirm-ClickTarget $X $Y $ExpectedRoot $ExpectedPid $ExpectedTitle $Probe -AllowTransition:$AllowTransition
    if ([WanzhouTrialNative]::AnyMouseButtonDown()) { throw "发送点击前用户按键未松开" }
    if ($Right) { [WanzhouTrialNative]::ClickRight() } else { [WanzhouTrialNative]::ClickLeft() }
}
function Invoke-TrayItem($Process, [string]$Name) {
    $menu = Open-TrialTrayMenu $Process
    Invoke-TrialMenuItem $Process $menu $Name
}
function Test-ProductionInput($Process, $Probe) {
    $hwnd = $Process.MainWindowHandle
    $rect = New-Object WanzhouTrialNative+RECT
    [void][WanzhouTrialNative]::GetWindowRect($hwnd, [ref]$rect)
    $x = [int]($rect.Left + ($rect.Right - $rect.Left) * .5)
    $y = [int]($rect.Top + ($rect.Bottom - $rect.Top) * .5)
    $script:probeClicks = 0
    Log "STEP 生产正常点击"
    Click-At $x $y $hwnd $Process.Id $false "" $Probe -AllowTransition
    [System.Windows.Forms.Application]::DoEvents()
    if ($script:probeClicks -ne 0) { throw "生产正常点击误穿透" }
    Log "STEP 开启生产完全穿透"
    Invoke-TrayItem $Process "完全鼠标穿透"
    Start-Sleep -Milliseconds 500
    Log "SETUP 本次探针置顶用于隔离背景，未修改角色命中阈值或样式"
    [void][WanzhouTrialNative]::SetForegroundWindow($Probe.Handle)
    [void][WanzhouTrialNative]::SetWindowPos($Probe.Handle, [IntPtr]::new(-1), 0, 0, 0, 0, 0x1 -bor 0x2 -bor 0x10)
    [void][WanzhouTrialNative]::SetWindowPos($hwnd, [IntPtr]::new(-1), 0, 0, 0, 0, 0x1 -bor 0x2 -bor 0x10)
    Click-At $x $y $Probe.Handle $script:NativePid $false $script:ProbeTitle $Probe -AllowTransition
    [System.Windows.Forms.Application]::DoEvents()
    if ($script:probeClicks -ne 1) { throw "生产完全穿透未恰好到达下层一次" }
    Log "STEP 取消生产完全穿透"
    Invoke-TrayItem $Process "完全鼠标穿透"
    Click-At $x $y $hwnd $Process.Id $false "" $Probe -AllowTransition
    [System.Windows.Forms.Application]::DoEvents()
    if ($script:probeClicks -ne 1) { throw "生产取消穿透后仍点击下层" }
    Log "PASS 生产包同一点正常/完全穿透/取消的实际下层计数为 0→1→1"

    $dragLeft = $rect.Left
    Confirm-ClickTarget $x $y $hwnd $Process.Id "" $Probe -AllowTransition
    if ([WanzhouTrialNative]::AnyMouseButtonDown()) { throw "生产拖动前按键未松开" }
    [WanzhouTrialNative]::SendLeft($true)
    try {
        for ($step = 1; $step -le 4; $step++) {
            $nextX = $x + 20 * $step; $nextY = $y + 5 * $step
            [void][WanzhouTrialNative]::SetCursorPos($nextX, $nextY)
            Start-Sleep -Milliseconds 60
            $current = New-Object WanzhouTrialNative+POINT
            [void][WanzhouTrialNative]::GetCursorPos([ref]$current)
            if ($current.X -ne $nextX -or $current.Y -ne $nextY) { throw "生产拖动被用户移动" }
        }
    }
    finally { [WanzhouTrialNative]::SendLeft($false) }
    [void][WanzhouTrialNative]::GetWindowRect($hwnd, [ref]$rect)
    if ($rect.Left -le $dragLeft) { throw "生产拖动未移动窗口" }
    Invoke-TrayItem $Process "找回小挽昼"
    Log "PASS 生产包真实拖动和托盘找回完成"
}
function Test-SecondLaunch($Process) {
    $before = New-Object WanzhouTrialNative+RECT
    [void][WanzhouTrialNative]::GetWindowRect($Process.MainWindowHandle, [ref]$before)
    $second = Start-Trial @()
    if (-not $second.WaitForExit(15000)) { $second.Kill(); throw "二次启动唤回超时" }
    if ($second.ExitCode -ne 0) { throw "二次启动退出码 $($second.ExitCode)" }
    $Process.Refresh()
    $after = New-Object WanzhouTrialNative+RECT
    [void][WanzhouTrialNative]::GetWindowRect($Process.MainWindowHandle, [ref]$after)
    if ($Process.HasExited -or $before.Left -ne $after.Left -or $before.Top -ne $after.Top) { throw "二次启动未唤回同一位置窗口" }
    Log "PASS 二次启动唤回同一窗口，退出码 0 且位置不变"
}
function Test-DirectFirstSelection($Probe) {
    $script:TrialHome = Join-Path $Work "direct first profile"
    $process = Start-Trial @()
    $dialog = Wait-TrialDialog $process
    Set-ModelFolderDialog $process $dialog
    $null = Wait-Character $process $Probe
    Log "PASS 全新隔离配置首次直接选目录并出画"
    Close-Trial $process
}
function ConvertTo-NativeArgument([string]$Value) {
    if ($Value -notmatch '[\s"]') { return $Value }
    $escaped = $Value -replace '(\\*)"', '$1$1\"'
    $escaped = $escaped -replace '(\\+)$', '$1$1'
    return '"' + $escaped + '"'
}
function Start-Trial([string[]]$Arguments) {
    $env:WANZHOU_PET_HOME = $TrialHome
    $quoted = @($Arguments | ForEach-Object { ConvertTo-NativeArgument $_ })
    $exe = Join-Path $Work "app\WanzhouPet.exe"
    $process = if ($quoted.Count -eq 0) {
        Start-Process -FilePath $exe -PassThru
    } else {
        Start-Process -FilePath $exe -ArgumentList $quoted -PassThru
    }
    $script:trials += @($process)
    return $process
}
function Get-TrialWindows([int]$Id) {
    $script:trialWindows = @()
    $callback = [WanzhouTrialNative+EnumProc]{
        param($hwnd, $unused)
        $owner = 0
        [void][WanzhouTrialNative]::GetWindowThreadProcessId($hwnd, [ref]$owner)
        if ($owner -eq $Id) {
            $class = New-Object System.Text.StringBuilder 256
            [void][WanzhouTrialNative]::GetClassName($hwnd, $class, $class.Capacity)
            $script:trialWindows += @(@{ Handle = $hwnd; Class = $class.ToString(); Visible = [WanzhouTrialNative]::IsWindowVisible($hwnd) })
        }
        return $true
    }
    [void][WanzhouTrialNative]::EnumWindows($callback, [IntPtr]::Zero)
    return $script:trialWindows
}
function Close-Trial($Process) {
    foreach ($window in Get-TrialWindows $Process.Id) {
        [void][WanzhouTrialNative]::PostMessage($window.Handle, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
    }
    if (-not $Process.WaitForExit(10000)) { $Process.Kill(); throw "生产包进程退出超时，已回收本次进程" }
}
function Wait-Character($Process, $Probe) {
    $best = 0
    $lastVisible = $false
    $lastTitle = ""
    $lastSize = "none"
    $backgroundRect = New-Object WanzhouTrialNative+RECT
    [void][WanzhouTrialNative]::GetWindowRect($Probe.Handle, [ref]$backgroundRect)
    [void][WanzhouTrialNative]::SetForegroundWindow($Probe.Handle)
    for ($i = 0; $i -lt 40; $i++) {
        [System.Windows.Forms.Application]::DoEvents()
        $Process.Refresh()
        $hwnd = $Process.MainWindowHandle
        if ($Process.HasExited) { throw "生产包进程提前退出" }
        if ($hwnd -ne 0) {
            $lastVisible = [WanzhouTrialNative]::IsWindowVisible($hwnd)
            $lastTitle = $Process.MainWindowTitle
            [void][WanzhouTrialNative]::SetForegroundWindow($Probe.Handle)
            [void][WanzhouTrialNative]::SetWindowPos($Probe.Handle, [IntPtr]::new(-1), 0, 0, 0, 0, 0x1 -bor 0x2 -bor 0x10)
            [void][WanzhouTrialNative]::SetWindowPos($hwnd, [IntPtr]::new(-1), $backgroundRect.Left + 60, $backgroundRect.Top + 70, 0, 0, 0x1 -bor 0x10)
            Start-Sleep -Milliseconds 300
            $hostRect = New-Object WanzhouTrialNative+RECT
            [void][WanzhouTrialNative]::GetWindowRect($hwnd, [ref]$hostRect)
            $lastSize = "$($hostRect.Right - $hostRect.Left)x$($hostRect.Bottom - $hostRect.Top)"
            if ($lastVisible -and $hostRect.Right - $hostRect.Left -gt 100) {
                $bitmap = [System.Drawing.Bitmap]::new($hostRect.Right - $hostRect.Left, $hostRect.Bottom - $hostRect.Top)
                $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
                try {
                    $graphics.CopyFromScreen($hostRect.Left, $hostRect.Top, 0, 0, $bitmap.Size)
                    $count = 0
                    for ($y = 60; $y -lt $bitmap.Height; $y += 2) {
                        for ($x = 0; $x -lt $bitmap.Width; $x += 2) {
                            $pixel = $bitmap.GetPixel($x, $y)
                            if ($pixel.R -lt 225 -or $pixel.G -lt 225 -or $pixel.B -lt 225) { $count++ }
                        }
                    }
                    if ($KeepLocalCapture -and $count -gt $best) { $bitmap.Save((Join-Path $Work "latest.png")) }
                }
                finally {
                    $graphics.Dispose()
                    $bitmap.Dispose()
                }
                if ($count -gt $best) { $best = $count }
                if ($count -gt 5000) { Log "PASS 生产包实际位图呈现角色，有效采样像素 $count"; return $hwnd }
            }
        }
        Start-Sleep -Milliseconds 400
    }
    throw "生产包未实际呈现角色，最高有效采样像素 $best，visible=$lastVisible，title=$lastTitle，size=$lastSize"
}
function Get-SafeTrialError($Failure) {
    return $Failure.Exception.Message.Replace($env:USERPROFILE, "<USER>").Replace($Work, "<TEST>").Replace($Model, "<MODEL>")
}
function Invoke-PackageStep([string]$Name, [scriptblock]$Body) {
    try {
        & $Body
        Log "STEP_DONE $Name"
        return $true
    }
    catch {
        $script:stepFailures++
        Log "FAIL $Name $(Get-SafeTrialError $_)"
        return $false
    }
}
$script:stepFailures = 0
try {
    $packageHash = (Get-FileHash $Package -Algorithm SHA256).Hash
    Log "PACKAGE_SHA256=$packageHash"
    Expand-Archive -Path $Package -DestinationPath (Join-Path $Work "app")
    $manifestFile = Join-Path $Work "app\SHA256SUMS.txt"
    $listed = @{}
    foreach ($line in Get-Content $manifestFile -Encoding ascii) {
        $expected = $line.Substring(0, 64)
        $relative = $line.Substring(66)
        $file = Join-Path $Work ("app\" + $relative.Replace('/', '\'))
        if ((Get-FileHash $file -Algorithm SHA256).Hash -ne $expected) { throw "ZIP 内文件校验失败：$relative" }
        $listed[$relative] = $true
    }
    $fileCount = @(Get-ChildItem (Join-Path $Work "app") -File -Recurse).Count
    if ($listed.Count + 1 -ne $fileCount) { throw "ZIP 内存在未登记文件" }
    Log "PASS ZIP 哈希、包内清单和解压文件一致，共 $fileCount 个文件"
    $exe = Join-Path $Work "app\WanzhouPet.exe"
    $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($exe)
    if ($null -eq $icon) { throw "生产 exe 无图标" }
    $icon.Dispose()
    Log "PASS 生产包 exe 图标可提取，解压目录含空格和中文"

    $first = Start-Trial @()
    $loaded = $null
    $mainReady = $false
    try {
        $dialog = Wait-TrialDialog $first
        [void][WanzhouTrialNative]::PostMessage($dialog.Handle, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
        Start-Sleep -Milliseconds 500
        if ($first.HasExited) { throw "取消目录选择后应用意外退出" }
        Log "PASS 无模型首次启动与取消选择"
        if ($DiagnosticModelArgument) {
            Close-Trial $first
            Log "DIAGNOSTIC 后续使用 --model，仅验证导入、菜单和重启，不证明普通用户托盘重选"
        } else {
            Select-ModelFromTray $first
        }
    }
    catch {
        $script:stepFailures++
        Log "FAIL 首次取消及托盘重选 $(Get-SafeTrialError $_)"
    }

    $script:probeClicks = 0
    $probe = New-Object System.Windows.Forms.Form
    $script:ProbeTitle = "隔离生产包验收背景 " + [guid]::NewGuid().ToString("N")
    $probe.Text = $script:ProbeTitle
    $probe.BackColor = [System.Drawing.Color]::White
    $probe.Width = 1000
    $probe.Height = 1000
    $probe.TopMost = $true
    $probe.ShowInTaskbar = $false
    $probe.add_MouseDown({ $script:probeClicks++ })
    $probe.StartPosition = "Manual"
    $probe.Location = [System.Drawing.Point]::new(80, 80)
    $probe.Show()
    [System.Windows.Forms.Application]::DoEvents()

    try {
        $loaded = if ($DiagnosticModelArgument) { Start-Trial @("--model", $Model) } else { $first }
        $hwnd = Wait-Character $loaded $probe
        $mainReady = $true
    }
    catch {
        $script:stepFailures++
        Log "FAIL 普通流程离线导入与出画 $(Get-SafeTrialError $_)"
    }
    if ($mainReady) {
        $null = Invoke-PackageStep "生产包真实右键" {
            $rect = New-Object WanzhouTrialNative+RECT
            [void][WanzhouTrialNative]::GetWindowRect($hwnd, [ref]$rect)
            $x = [int]($rect.Left + ($rect.Right - $rect.Left) * .5)
            $y = [int]($rect.Top + ($rect.Bottom - $rect.Top) * .5)
            Click-At $x $y $hwnd $loaded.Id $true "" $probe -AllowTransition
            $menus = @()
            for ($i = 0; $i -lt 20 -and $menus.Count -eq 0; $i++) {
                Start-Sleep -Milliseconds 100
                $menus = @(Get-TrialWindows $loaded.Id | Where-Object { $_.Visible -and $_.Handle -ne $hwnd -and $_.Class -like "WindowsForms10*" })
            }
            if ($menus.Count -ne 1) { throw "生产包唯一右键菜单未出现" }
            $menu = $menus[0]
            [void][WanzhouTrialNative]::SetForegroundWindow($menu.Handle)
            [void][WanzhouTrialNative]::PostMessage($menu.Handle, 0x100, [IntPtr]27, [IntPtr]::Zero)
            [void][WanzhouTrialNative]::PostMessage($menu.Handle, 0x101, [IntPtr]27, [IntPtr]::Zero)
            Log "PASS 生产包真实右键出现原生菜单"
        }
        $null = Invoke-PackageStep "二次启动唤回" { Test-SecondLaunch $loaded }
        if (-not $SkipProductionInput) { $null = Invoke-PackageStep "穿透、恢复与真实拖动" { Test-ProductionInput $loaded $probe } }
        $null = Invoke-PackageStep "正常退出" { Close-Trial $loaded }
        $script:TrialHome = Join-Path $Work "profile"
        $null = Invoke-PackageStep "无参数重启" {
            $restart = Start-Trial @()
            try {
                $null = Wait-Character $restart $probe
                Log "PASS 生产包无参数重启直接离线导入并出画"
            }
            finally { Close-Trial $restart }
        }
    }
    $null = Invoke-PackageStep "全新隔离配置首次直选" { Test-DirectFirstSelection $probe }
    $script:TrialHome = Join-Path $Work "rejected profile"
    $null = Invoke-PackageStep "拒绝测试参数" {
        $rejected = Start-Trial @("--host-check")
        if (-not $rejected.WaitForExit(10000)) { $rejected.Kill(); throw "测试参数拒绝超时" }
        if ($rejected.ExitCode -ne 2) { throw "生产包测试参数退出码 $($rejected.ExitCode)，预期 2" }
        Log "PASS 生产包 --host-check 退出 2，未启动注入或截图功能"
    }
    if ($script:stepFailures -ne 0) { throw "本轮生产包有 $script:stepFailures 个独立失败项，详见同轮日志" }
    Log "PASS 生产包首次启动、取消、导入、菜单、重启和独立清理均完成；未覆盖日用安装或设置"
}
catch {
    $message = $_.Exception.Message.Replace($env:USERPROFILE, "<USER>").Replace($Work, "<TEST>").Replace($Model, "<MODEL>")
    Log "FAIL $message"
    throw
}
finally {
    if ($null -ne $probe -and -not $probe.IsDisposed) { $probe.Close(); $probe.Dispose() }
    [Environment]::SetEnvironmentVariable("WANZHOU_PET_HOME", $previousPetHome, "Process")
    foreach ($process in $script:trials) {
        if ($null -ne $process -and -not $process.HasExited) {
            try { Close-Trial $process } catch { }
        }
    }
    if ($EvidenceDirectory) {
        New-Item -ItemType Directory -Path $Evidence -Force | Out-Null
        $script:lines | Out-File (Join-Path $Evidence "package-check.log") -Encoding utf8
    }
    if ($KeepLocalCapture) {
        $capture = Join-Path $Root ".test"
        New-Item -ItemType Directory -Path $capture -Force | Out-Null
        if (Test-Path (Join-Path $Work "latest.png")) { Copy-Item (Join-Path $Work "latest.png") (Join-Path $capture "package-check.png") -Force }
        if (Test-Path (Join-Path $Work "dialog.png")) { Copy-Item (Join-Path $Work "dialog.png") (Join-Path $capture "dialog.png") -Force }
    }
    Remove-Item $Work -Recurse -Force -ErrorAction SilentlyContinue
}
