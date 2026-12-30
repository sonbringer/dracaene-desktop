param([string]$Configuration = "Release")
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$ErrorActionPreference = "Stop"
$env:DOTNET_CLI_TELEMETRY_OPTOUT = "1"
$Root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
$Build = Join-Path $Root ".build\windows"
$Runtime = Join-Path $Build "runtime"
$Output = Join-Path $Build "app"
if (Test-Path $Build) { Remove-Item $Build -Recurse -Force }
New-Item -ItemType Directory -Path $Runtime -Force | Out-Null
& node (Join-Path $Root "scripts\bundle.mjs") $Runtime
if ($LASTEXITCODE -ne 0) { throw "共享渲染资源构建失败" }
Set-Content -Path (Join-Path $Runtime "unexpected-build-probe.txt") -Value "must not publish" -Encoding UTF8
& dotnet publish (Join-Path $Root "desktop\windows\WanzhouPet.csproj") -c $Configuration -r win-x64 --self-contained false -p:WanzhouTestBuild=true -o $Output
if ($LASTEXITCODE -ne 0) { throw "Windows 宿主构建失败" }
$publishedRuntime = Join-Path $Output "runtime"
$actual = @(Get-ChildItem $publishedRuntime -File -Recurse | ForEach-Object { $_.FullName.Substring($publishedRuntime.Length + 1).Replace('\', '/') })
[Array]::Sort($actual, [StringComparer]::Ordinal)
$expected = @("ThirdParty.txt", "settings.json", "stage.html")
if (($actual -join "`n") -ne ($expected -join "`n")) { throw "发布运行文件不符合白名单：$($actual -join ', ')" }
if (Test-Path (Join-Path $Output "unexpected-build-probe.txt")) { throw "多余文件进入了发布目录" }
if (Test-Path (Join-Path $publishedRuntime "unexpected-build-probe.txt")) { throw "多余运行文件进入了发布目录" }
Write-Host "PASS 发布目录仅含 stage.html、settings.json、ThirdParty.txt 三个运行文件"
Write-Host "Built $Output\WanzhouPet.exe"
