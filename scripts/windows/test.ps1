param([switch]$HostCheck)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$ErrorActionPreference = "Stop"
$env:DOTNET_CLI_TELEMETRY_OPTOUT = "1"
$Root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
$Runtime = Join-Path $Root ".build\windows\runtime"
New-Item -ItemType Directory -Path $Runtime -Force | Out-Null
& node (Join-Path $Root "scripts\bundle.mjs") $Runtime
if ($LASTEXITCODE -ne 0) { throw "测试所需共享资源生成失败" }
foreach ($name in @("stage.html", "settings.json", "ThirdParty.txt")) {
    if (-not (Test-Path (Join-Path $Runtime $name))) { throw "测试资源缺失：$name" }
}
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class WanzhouTestExitCode {
  [DllImport("kernel32.dll", SetLastError=true)] public static extern bool GetExitCodeProcess(IntPtr handle, out uint code);
}
'@
function Get-ActualExitCode([IntPtr]$Handle) {
    $code = 0
    if ($Handle -eq [IntPtr]::Zero -or -not [WanzhouTestExitCode]::GetExitCodeProcess($Handle, [ref]$code)) { throw "无法读取测试进程退出码" }
    return [int]$code
}
function ConvertTo-NativeArgument([string]$Value) {
    if ($Value -notmatch '[\s"]') { return $Value }
    $escaped = $Value -replace '(\\*)"', '$1$1\"'
    $escaped = $escaped -replace '(\\+)$', '$1$1'
    return '"' + $escaped + '"'
}
function Wait-TestProcess($Process, [int]$TimeoutMs = 90000) {
    if (-not $Process.WaitForExit($TimeoutMs)) {
        $Process.CloseMainWindow()
        if (-not $Process.WaitForExit(5000)) { $Process.Kill() }
        throw "测试进程超过 ${TimeoutMs}ms，已回收本次宿主"
    }
}
$script:TestProcesses = @()
$Project = Join-Path $Root "desktop\windows\WanzhouPet.csproj"
& dotnet build $Project -c Debug -p:WanzhouTestBuild=true
if ($LASTEXITCODE -ne 0) { throw "Windows 测试构建失败" }
$Assembly = Join-Path $Root "desktop\windows\bin\Debug\net10.0-windows10.0.17763.0\win-x64\WanzhouPet.dll"
& dotnet $Assembly --self-test
if ($LASTEXITCODE -ne 0) { throw "Windows 自测失败" }
if ($HostCheck) {
    Write-Host "NOTICE 宿主输入测试即将开始，请暂时不要操作鼠标"
    & (Join-Path $PSScriptRoot "build.ps1")
    if ($LASTEXITCODE -ne 0) { throw "Windows 实机探针构建失败" }
    $Exe = Join-Path $Root ".build\windows\app\WanzhouPet.exe"
    $Temp = Join-Path $env:TEMP ("WanzhouPet 中文 " + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $Temp | Out-Null
    function Invoke-HostTest([string]$Name, [int]$ExpectedExit, [string]$ExpectedStatus, [string[]]$Extra, [bool]$ExpectResult = $true) {
        $stdout = Join-Path $Temp "$Name.out.txt"
        $stderr = Join-Path $Temp "$Name.err.txt"
        $result = Join-Path $Temp "$Name.json"
        $arguments = @("--host-check", "--result", $result) + $Extra
        $quoted = @($arguments | ForEach-Object { ConvertTo-NativeArgument $_ })
        $process = Start-Process -FilePath $Exe -ArgumentList $quoted -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
        $processHandle = $process.Handle
        $script:TestProcesses += @($process)
        Wait-TestProcess $process
        Get-Content $stdout -Encoding UTF8 | ForEach-Object { Write-Host "[$Name] $_" }
        if ((Get-Item $stderr).Length -gt 0) { Get-Content $stderr -Encoding UTF8 | ForEach-Object { Write-Host "[$Name] $_" } }
        $actualExit = Get-ActualExitCode $processHandle
        if ($actualExit -ne $ExpectedExit) { throw "$Name 退出码 $actualExit，预期 $ExpectedExit" }
        if (-not $ExpectResult) {
            if (Test-Path $result) { throw "$Name 占用路径意外生成结果" }
            Write-Host "PASS $Name 实际退出码 $ExpectedExit，无完成结果"
            return
        }
        if (-not (Test-Path $result)) { throw "$Name 缺少本次完成结果" }
        $data = Get-Content $result -Encoding UTF8 -Raw | ConvertFrom-Json
        $output = Get-Content $stdout -Encoding UTF8 -Raw
        if ($data.status -ne $ExpectedStatus -or $data.runId -notmatch "^[a-f0-9]{32}$" -or
            $output -notmatch [regex]::Escape("START host-check run=$($data.runId)") -or
            $output -notmatch [regex]::Escape("DONE host-check run=$($data.runId) exit=$ExpectedExit")) {
            throw "$Name 的启动、完成、结果文件不匹配"
        }
        Write-Host "PASS $Name 本次启动、完成和结果一致，退出码 $ExpectedExit"
    }
    try {
        $holdOut = Join-Path $Temp "occupied-first.out.txt"
        $holdErr = Join-Path $Temp "occupied-first.err.txt"
        $holdResult = Join-Path $Temp "occupied-first.json"
        $holdArgs = @("--host-check", "--force-timeout", "--result", $holdResult) | ForEach-Object { ConvertTo-NativeArgument $_ }
        $hold = Start-Process -FilePath $Exe -ArgumentList $holdArgs -RedirectStandardOutput $holdOut -RedirectStandardError $holdErr -PassThru
        $holdHandle = $hold.Handle
        $script:TestProcesses += @($hold)
        Start-Sleep -Milliseconds 300
        if ($hold.HasExited) { throw "占用用例首进程在第二个进程启动前退出" }
        try {
            Invoke-HostTest "occupied-second" 75 "" @() $false
        }
        finally {
            Wait-TestProcess $hold 15000
        }
        Get-Content $holdOut -Encoding UTF8 | ForEach-Object { Write-Host "[occupied-first] $_" }
        if ((Get-Item $holdErr).Length -gt 0) { Get-Content $holdErr -Encoding UTF8 | ForEach-Object { Write-Host "[occupied-first] $_" } }
        $holdExit = Get-ActualExitCode $holdHandle
        if ($holdExit -ne 1 -or -not (Test-Path $holdResult)) { throw "已有实例测试的首个进程未按超时路径结束 exit=$holdExit result=$(Test-Path $holdResult)" }
        Write-Host "PASS occupied-first 独立超时结束，退出码 1"
        Invoke-HostTest "failure" 1 "FAIL" @("--force-failure")
        Invoke-HostTest "timeout" 1 "FAIL" @("--force-timeout")
        Invoke-HostTest "success" 0 "PASS" @()
        Invoke-HostTest "close-input" 0 "PASS" @("--close-during-input")
    }
    finally {
        foreach ($process in $script:TestProcesses) {
            if ($null -ne $process -and -not $process.HasExited) {
                $process.CloseMainWindow()
                if (-not $process.WaitForExit(5000)) { $process.Kill() }
            }
        }
        Remove-Item $Temp -Recurse -Force -ErrorAction SilentlyContinue
    }
}
