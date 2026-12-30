param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Arguments)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$ErrorActionPreference = "Stop"
& (Join-Path $PSScriptRoot "build.ps1")
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$Root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
& (Join-Path $Root ".build\windows\app\WanzhouPet.exe") @Arguments
exit $LASTEXITCODE
