$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
function ConvertTo-NativeArgument([string]$Value) {
    if ($Value -notmatch '[\s"]') { return $Value }
    $escaped = $Value -replace '(\\*)"', '$1$1\"'
    $escaped = $escaped -replace '(\\+)$', '$1$1'
    return '"' + $escaped + '"'
}
$TestHome = Join-Path $env:TEMP ("WanzhouPet smoke 中文 " + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $TestHome | Out-Null
$Root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
$Exe = Join-Path $Root ".build\windows\app\WanzhouPet.exe"
if (-not (Test-Path $Exe)) { & (Join-Path $PSScriptRoot "build.ps1") }
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class WanzhouSmokeWindows {
  public delegate bool EnumProc(IntPtr hwnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc callback, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hwnd, uint message, IntPtr wParam, IntPtr lParam);
}
'@
function Close-TestWindows([int]$ProcessId) {
    $callback = [WanzhouSmokeWindows+EnumProc]{
        param($hwnd, $parameter)
        $owner = 0
        [void][WanzhouSmokeWindows]::GetWindowThreadProcessId($hwnd, [ref]$owner)
        if ($owner -eq $ProcessId) {
            [void][WanzhouSmokeWindows]::PostMessage($hwnd, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
        }
        return $true
    }
    [void][WanzhouSmokeWindows]::EnumWindows($callback, [IntPtr]::Zero)
}
$first = $null
try {
    $firstArgs = @("--check", "--test-home", $TestHome) | ForEach-Object { ConvertTo-NativeArgument $_ }
    $first = Start-Process -FilePath $Exe -ArgumentList $firstArgs -PassThru
    Start-Sleep -Seconds 3
    $first.Refresh()
    if ($first.HasExited) { throw "首次启动提前退出" }
    $second = Start-Process -FilePath $Exe -ArgumentList $firstArgs -PassThru
    if (-not $second.WaitForExit(15000)) { $second.Kill(); throw "第二次启动等待超时" }
    if ($second.ExitCode -ne 0) { throw "第二次启动退出码 $($second.ExitCode)" }
    Start-Sleep -Milliseconds 500
    $during = @(Get-CimInstance Win32_Process -Filter "Name='WanzhouPet.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like "*$TestHome*" }).Count
    if ($during -ne 1) { throw "两次启动后实例数为 $during" }
    Write-Host "PASS 第二次启动退出码 0，宿主实例数 1"
    Close-TestWindows $first.Id
    if (-not $first.WaitForExit(5000)) { throw "测试宿主未响应退出" }
    Start-Sleep -Milliseconds 500
    $after = @(Get-CimInstance Win32_Process -Filter "Name='WanzhouPet.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like "*$TestHome*" }).Count
    if ($after -ne 0) { throw "退出后宿主进程数为 $after" }
    $views = Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like "*$TestHome*" }
    if (@($views).Count -ne 0) { throw "退出后仍有本应用 WebView2 进程" }
    Write-Host "PASS 退出后宿主进程数 0，关联 WebView2 进程数 0"
}
finally {
    if ($null -ne $first -and -not $first.HasExited) {
        Close-TestWindows $first.Id
        if (-not $first.WaitForExit(1500)) { $first.Kill() }
    }
    Remove-Item $TestHome -Recurse -Force -ErrorAction SilentlyContinue
}
