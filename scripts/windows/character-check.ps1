param(
    [Parameter(Mandatory = $true)][string]$Model,
    [string]$EvidenceDirectory = "",
    [switch]$KeepLocalCaptures,
    [switch]$OnlyDaily,
    [string]$DailyPart = "",
    [switch]$OnlyMenu,
    [switch]$OnlyPosition
)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$ErrorActionPreference = "Stop"
Write-Host "NOTICE 角色测试即将开始，请暂时不要操作鼠标；输入只允许进入隔离测试窗口"
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class WanzhouCharacterExitCode {
  [DllImport("kernel32.dll", SetLastError=true)] public static extern bool GetExitCodeProcess(IntPtr handle, out uint code);
}
'@
function Get-ProcessExitCode([IntPtr]$Handle) {
    $code = 0
    if ($Handle -eq [IntPtr]::Zero -or -not [WanzhouCharacterExitCode]::GetExitCodeProcess($Handle, [ref]$code)) { throw "无法读取角色测试进程退出码" }
    return [int]$code
}
function ConvertTo-NativeArgument([string]$Value) {
    if ($Value -notmatch '[\s"]') { return $Value }
    $escaped = $Value -replace '(\\*)"', '$1$1\"'
    $escaped = $escaped -replace '(\\+)$', '$1$1'
    return '"' + $escaped + '"'
}
$Root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
$Exe = Join-Path $Root ".build\windows\app\WanzhouPet.exe"
$Work = Join-Path $env:TEMP ("WanzhouPet character 中文 " + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $Work | Out-Null
$Evidence = if ($EvidenceDirectory) { [System.IO.Path]::GetFullPath($EvidenceDirectory) } else { $Work }
New-Item -ItemType Directory -Path $Evidence -Force | Out-Null
$script:ActiveRuns = @()
function Start-CharacterProcess([string]$Name, [string[]]$Arguments) {
    $stdout = Join-Path $Work "$Name.out.txt"
    $stderr = Join-Path $Work "$Name.err.txt"
    $quoted = @($Arguments | ForEach-Object { ConvertTo-NativeArgument $_ })
    $process = Start-Process -FilePath $Exe -ArgumentList $quoted -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
    $run = @{ Process = $process; Handle = $process.Handle; Stdout = $stdout; Stderr = $stderr; Result = Join-Path $Work "$Name.json" }
    $script:ActiveRuns += @($run)
    return $run
}
function Stop-TestChildren($Run) {
    $text = ""
    if (Test-Path $Run.Stdout) { $text = [string](Get-Content $Run.Stdout -Encoding UTF8 -Raw) }
    $match = [regex]::Match($text, 'START character-check run=([a-f0-9]{32})')
    if (-not $match.Success) { return }
    $runId = $match.Groups[1].Value
    $children = Get-CimInstance Win32_Process -Filter "Name='WanzhouPet.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like "*$runId*" }
    foreach ($child in $children) { Stop-Process -Id $child.ProcessId -Force -ErrorAction SilentlyContinue }
}
function Complete-CharacterProcess($Run, [int]$ExpectedExit, [string]$LogName, [int]$TimeoutMs = 150000) {
    if (-not $Run.Process.WaitForExit($TimeoutMs)) {
        $Run.Process.CloseMainWindow()
        if (-not $Run.Process.WaitForExit(5000)) { $Run.Process.Kill() }
        throw "角色测试超过外层 ${TimeoutMs}ms 超时，已回收本次宿主"
    }
    $exitCode = Get-ProcessExitCode $Run.Handle
    $lines = @(Get-Content $Run.Stdout -Encoding UTF8)
    if ((Get-Item $Run.Stderr).Length -gt 0) { $lines += @(Get-Content $Run.Stderr -Encoding UTF8) }
    $lines = @($lines | ForEach-Object { $_.ToString().Replace($env:USERPROFILE, "<USER>").Replace($Model, "<MODEL>").Replace($Work, "<TEST>") })
    if ($ExpectedExit -eq 75 -and $exitCode -eq 75) { $lines += "PASS 第二个角色测试进程退出码 75，无本次完成结果" }
    $lines | ForEach-Object { Write-Host $_ }
    $lines | Out-File (Join-Path $Evidence $LogName) -Encoding utf8
    if ($exitCode -ne $ExpectedExit) { throw "角色测试退出码 $exitCode，预期 $ExpectedExit" }
    if ($ExpectedExit -eq 75) {
        if (Test-Path $Run.Result) { throw "占用路径意外生成完成结果" }
        return $null
    }
    if (-not (Test-Path $Run.Result)) { throw "缺少本次角色测试完成结果" }
    $result = Get-Content $Run.Result -Encoding UTF8 -Raw | ConvertFrom-Json
    if ($result.runId -notmatch "^[a-f0-9]{32}$") { throw "角色测试结果缺少本轮 ID" }
    return $result
}
function Assert-SamePosition($Before, $After, [string]$Label) {
    foreach ($key in @("left", "top", "width", "height")) {
        if ([math]::Abs([double]$Before.$key - [double]$After.$key) -gt 1) { throw "$Label 的 $key 不一致" }
    }
    Write-Host "PASS $Label 位置与尺寸一致"
    if ($null -ne $Before.PSObject.Properties["yaw"] -and $null -ne $After.PSObject.Properties["yaw"]) {
        if ($Before.yaw -ne $After.yaw -or $Before.pitch -ne $After.pitch -or $Before.face -ne $After.face -or
            [math]::Abs([double]$Before.sizePercent - [double]$After.sizePercent) -gt 1) { throw "$Label 的外观或大小不一致" }
        Write-Host "PASS $Label 的表情、双轴、俯角手动标记与全局大小一致"
    }
}
try {
    if (-not $OnlyDaily -and -not $OnlyMenu -and -not $OnlyPosition) {
        $initHome = Join-Path $Work "init failure 中文"
        $init = Start-CharacterProcess "init-failure" @("--character-check", "--model", $Model, "--test-home", $initHome, "--result", (Join-Path $Work "init-failure.json"), "--force-init-failure")
        $initResult = Complete-CharacterProcess $init 1 "character-init-failure.log" 20000
        if ($initResult.status -ne "FAIL" -or $initResult.message -notmatch "初始化失败") { throw "持续初始化故障没有按失败结果收尾" }
        Write-Host "PASS 角色初始化故障在外层超时前退出 1，未启动输入探针"
    }

    $parts = if ($OnlyPosition -or $OnlyMenu) { @() } elseif ($DailyPart) { @($DailyPart) } else { @("appearance", "tray", "tap", "stroke", "right", "wheel", "recovery", "preferences", "performance") }
    foreach ($part in $parts) {
        $dailyHome = Join-Path $Work "daily $part 中文"
        $daily = Start-CharacterProcess "daily-$part" @("--character-check", "--daily-check", "--daily-part", $part, "--model", $Model, "--test-home", $dailyHome, "--result", (Join-Path $Work "daily-$part.json"))
        $dailyResult = Complete-CharacterProcess $daily 0 "character-$part.log" 150000
        if ($dailyResult.status -ne "PASS") { throw "日用 $part 测试失败" }
        if ($part -eq "preferences") {
            $preferenceRestart = Start-CharacterProcess "preference-restart" @("--verify-restart", "--test-home", $dailyHome, "--result", (Join-Path $Work "preference-restart.json"))
            $preferenceRestarted = Complete-CharacterProcess $preferenceRestart 0 "character-preferences-restart.log" 45000
            Assert-SamePosition $dailyResult $preferenceRestarted "非默认外观、找回、正常退出与第一次重启"
            $preferenceRestart2 = Start-CharacterProcess "preference-restart-2" @("--verify-restart", "--test-home", $dailyHome, "--result", (Join-Path $Work "preference-restart-2.json"))
            $preferenceRestarted2 = Complete-CharacterProcess $preferenceRestart2 0 "character-preferences-restart-2.log" 45000
            Assert-SamePosition $dailyResult $preferenceRestarted2 "非默认外观、第二次正常退出与重启"
        }
    }
    if ($OnlyDaily) { return }

    if (-not $OnlyPosition) {
        $menuHome = Join-Path $Work "menu check 中文"
        $menu = Start-CharacterProcess "menu" @("--character-check", "--menu-check", "--model", $Model, "--test-home", $menuHome, "--result", (Join-Path $Work "menu.json"))
        $menuResult = Complete-CharacterProcess $menu 0 "character-menu.log" 70000
        if ($menuResult.status -ne "PASS") { throw "固定菜单或帧率回归失败" }
        if ($OnlyMenu) { return }
    }

    $first = Start-CharacterProcess "first" @("--character-check", "--find-only", "--model", $Model, "--test-home", $Work, "--result", (Join-Path $Work "first.json"), "--cold-start-queue", "--fail-init-once", "--recover-init")
    Start-Sleep -Seconds 2
    if ($first.Process.HasExited) { throw "首个角色测试在占用用例前退出" }
    $busy = Start-CharacterProcess "busy" @("--character-check", "--model", $Model, "--test-home", $Work, "--result", (Join-Path $Work "busy.json"))
    $null = Complete-CharacterProcess $busy 75 "character-busy.log" 15000
    $result = Complete-CharacterProcess $first 0 "character-check.log"
    if ($result.status -ne "PASS") { throw "真实角色测试失败：$($result.message)" }

    $restart = Start-CharacterProcess "restart" @("--verify-restart", "--test-home", $Work, "--result", (Join-Path $Work "restart.json"))
    $restarted = Complete-CharacterProcess $restart 0 "character-restart.log" 45000
    if ($restarted.status -ne "PASS" -or -not $restarted.restartedWithoutModel) { throw "无参数重启未使用已保存目录" }
    Assert-SamePosition $result $restarted "找回、正常退出、无参数重启"

    $directHome = Join-Path $Work "direct drag 中文"
    $direct = Start-CharacterProcess "direct" @("--character-check", "--direct-drag", "--model", $Model, "--test-home", $directHome, "--result", (Join-Path $Work "direct.json"))
    $directResult = Complete-CharacterProcess $direct 0 "character-direct-drag.log" 45000
    $directRestart = Start-CharacterProcess "direct-restart" @("--verify-restart", "--test-home", $directHome, "--result", (Join-Path $Work "direct-restart.json"))
    $directRestarted = Complete-CharacterProcess $directRestart 0 "character-direct-restart.log" 45000
    Assert-SamePosition $directResult $directRestarted "直接拖动、正常退出、无参数重启"

    $views = @()
    for ($i = 0; $i -lt 50; $i++) {
        $views = @(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" -ErrorAction SilentlyContinue |
            Where-Object { $_.CommandLine -like "*$Work*" })
        if ($views.Count -eq 0) { break }
        Start-Sleep -Milliseconds 100
    }
    if ($views.Count -ne 0) { throw "角色测试退出 5 秒后仍有测试 WebView2 进程" }
    Write-Host "PASS 初始化故障、找回重启、直接拖动重启及全部测试进程清理通过；含空格和中文路径有效"
}
finally {
    foreach ($run in $script:ActiveRuns) {
        if ($null -ne $run.Process -and -not $run.Process.HasExited) {
            $run.Process.CloseMainWindow()
            if (-not $run.Process.WaitForExit(5000)) { $run.Process.Kill() }
        }
        Stop-TestChildren $run
    }
    if ($KeepLocalCaptures) {
        $captures = Join-Path $Root ".test\character-captures"
        New-Item -ItemType Directory -Path $captures -Force | Out-Null
        foreach ($capture in @(@("first.json.idle.png", "idle.png"), @("menu.json.seat.png", "seat.png"), @("restart.json.png", "restart.png"))) {
            $source = Join-Path $Work $capture[0]
            if (Test-Path $source) { Copy-Item $source (Join-Path $captures $capture[1]) -Force }
        }
    }
    Remove-Item $Work -Recurse -Force -ErrorAction SilentlyContinue
}
