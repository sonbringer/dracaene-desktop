param([string]$OutputDirectory = "")
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$ErrorActionPreference = "Stop"
$env:DOTNET_CLI_TELEMETRY_OPTOUT = "1"
$Root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
$Output = if ($OutputDirectory) { [System.IO.Path]::GetFullPath($OutputDirectory) } else { Join-Path $Root "artifacts" }
$Stage = Join-Path $Root (".package-staging\" + [guid]::NewGuid().ToString("N"))
$Clean = Join-Path $Stage "src"
$App = Join-Path $Stage "app"
$SourceFiles = @(
    "package.json", "package-lock.json", "scripts/bundle.mjs", "LICENSE", "licenses/mmd-parser.txt",
    "desktop/motion/engine.js", "desktop/motion/player.js", "desktop/motion/triggers.js",
    "desktop/rig/standing.js", "desktop/rig/expressions.js", "desktop/rig/hit-test.js",
    "desktop/runtime/actions.js", "desktop/runtime/camera.js", "desktop/runtime/clips.js", "desktop/runtime/idle.js",
    "desktop/runtime/model.js", "desktop/runtime/poses.js", "desktop/runtime/rig.js", "desktop/runtime/walk.js",
    "desktop/runtime/controller.js", "desktop/runtime/settings.json",
    "desktop/windows/GlobalUsings.cs", "desktop/windows/HostPreferences.cs", "desktop/windows/ModelFolder.cs",
    "desktop/windows/NativeMethods.cs", "desktop/windows/PetStatus.cs", "desktop/windows/PetWindow.cs",
    "desktop/windows/PetWindow.Daily.cs", "desktop/windows/Program.cs", "desktop/windows/UserSettingsStore.cs",
    "desktop/windows/WanzhouPet.csproj", "desktop/windows/app.manifest", "desktop/windows/packages.lock.json",
    "desktop/windows/Assets/Pet.ico", "desktop/windows/Assets/TrayOnDark.ico", "desktop/windows/Assets/TrayOnLight.ico"
)
New-Item -ItemType Directory -Path $Clean -Force | Out-Null
$Owner = Join-Path $Stage ".wanzhou-package-owner"
Set-Content $Owner "owned" -Encoding ascii
try {
    foreach ($relative in $SourceFiles) {
        $source = Join-Path $Root ($relative.Replace('/', '\'))
        if (-not (Test-Path $source -PathType Leaf)) { throw "打包源文件缺失：$relative" }
        $target = Join-Path $Clean ($relative.Replace('/', '\'))
        New-Item -ItemType Directory -Path (Split-Path $target) -Force | Out-Null
        Copy-Item $source $target
    }
    Push-Location $Clean
    try {
        & npm.cmd ci --ignore-scripts
        if ($LASTEXITCODE -ne 0) { throw "锁定 Node 依赖安装失败" }
        & node scripts/bundle.mjs .build/windows/runtime
        if ($LASTEXITCODE -ne 0) { throw "共享资源生成失败" }
        & dotnet restore desktop/windows/WanzhouPet.csproj -r win-x64 --locked-mode -p:WanzhouTestBuild=false
        if ($LASTEXITCODE -ne 0) { throw "锁定 NuGet 还原失败" }
        & dotnet publish desktop/windows/WanzhouPet.csproj -c Release -r win-x64 --self-contained true --no-restore `
            -p:WanzhouTestBuild=false -p:DebugType=None -p:DebugSymbols=false -o $App
        if ($LASTEXITCODE -ne 0) { throw "生产发布失败" }
    }
    finally { Pop-Location }
    $runtime = Join-Path $App "runtime"
    $actual = @(Get-ChildItem $runtime -File -Recurse | ForEach-Object { $_.FullName.Substring($runtime.Length + 1).Replace('\', '/') })
    [Array]::Sort($actual, [StringComparer]::Ordinal)
    if (($actual -join "`n") -ne "ThirdParty.txt`nsettings.json`nstage.html") { throw "生产运行资源白名单失败" }
    foreach ($name in @("stage.html", "settings.json", "ThirdParty.txt")) {
        if ((Get-FileHash (Join-Path $Clean ".build\windows\runtime\$name")).Hash -ne
            (Get-FileHash (Join-Path $runtime $name)).Hash) { throw "生产资源与共享 bundle 不一致：$name" }
    }
    $forbidden = @(Get-ChildItem $App -File -Recurse | Where-Object {
        $_.Extension -match '^\.(pmx|png|jpg|jpeg|gif|pdb|log|zip)$' -or $_.Name -match 'HostCheck|CharacterCheck|DailyCheck|ClickProbe|SelfTest'
    })
    if ($forbidden.Count) { throw "生产目录包含排除文件" }
    New-Item -ItemType Directory -Path (Join-Path $App "Licenses") -Force | Out-Null
    $dotnet = Split-Path (Get-Command dotnet).Path
    Copy-Item (Join-Path $dotnet "LICENSE.txt") (Join-Path $App "Licenses\dotnet.txt")
    $nuget = if ($env:NUGET_PACKAGES) { $env:NUGET_PACKAGES } else { Join-Path $env:USERPROFILE ".nuget\packages" }
    Copy-Item (Join-Path $nuget "microsoft.web.webview2\1.0.4443.33\LICENSE.txt") (Join-Path $App "Licenses\WebView2.txt")
    $manifest = @()
    foreach ($file in Get-ChildItem $App -File -Recurse | Sort-Object FullName) {
        $relative = $file.FullName.Substring($App.Length + 1).Replace('\', '/')
        $manifest += "$(Get-FileHash $file.FullName -Algorithm SHA256 | Select-Object -ExpandProperty Hash)  $relative"
    }
    $manifest | Out-File (Join-Path $App "SHA256SUMS.txt") -Encoding ascii
    New-Item -ItemType Directory -Path $Output -Force | Out-Null
    $version = (Get-Content -Raw -Encoding UTF8 (Join-Path $Clean "package.json") | ConvertFrom-Json).version
    $name = "WanzhouPet-win-x64-$version-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".zip"
    $package = Join-Path $Output $name
    if (Test-Path $package) { throw "同名产物已存在，已保护上一版" }
    $zipStage = Join-Path $Stage "package.zip"
    Compress-Archive -Path (Join-Path $App "*") -DestinationPath $zipStage -CompressionLevel Optimal
    Move-Item $zipStage $package
    $hash = Get-FileHash $package -Algorithm SHA256
    "$($hash.Hash)  $name" | Out-File "$package.sha256" -Encoding ascii
    Write-Host "PACKAGE_PATH=$package"
    Write-Host "PACKAGE_SHA256=$($hash.Hash)"
    Write-Host "PASS 自包含 x64 便携 ZIP 已从当前仓库的明确源文件清单生成，无交接目录依赖或测试入口"
}
finally {
    if ((Test-Path $Owner -PathType Leaf) -and (Get-Content $Owner -Raw).Trim() -eq "owned") { Remove-Item $Stage -Recurse -Force -ErrorAction SilentlyContinue }
}
