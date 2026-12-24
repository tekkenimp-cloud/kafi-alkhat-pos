<#
.SYNOPSIS
  سكربت نشر تحديث جديد لمنظومة كافي الخط مباشرة إلى GitHub Releases بضغطة واحدة!
.EXAMPLE
  .\publish-update.ps1 -Version 1.0.1 -Notes "إضافة أصناف جديدة وتحسينات"
#>
param(
    [string]$Version = "",
    [string]$Notes = "تحديث جديد لمنظومة مبيعات كافي الخط"
)

$ErrorActionPreference = "Stop"

# Ensure portable Node and Git are in PATH if present
$nodeDir = "C:\Users\anwra\AppData\Local\Programs\node-portable\node-v22.23.5-win-x64"
$gitDir  = "C:\Users\anwra\AppData\Local\Programs\git-portable\cmd"
if (Test-Path $nodeDir) { $env:PATH = "$nodeDir;$env:PATH" }
if (Test-Path $gitDir)  { $env:PATH = "$gitDir;$env:PATH" }

Set-Location $PSScriptRoot

$pkgPath = Join-Path $PSScriptRoot "package.json"
$pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
$owner = $pkg.build.publish[0].owner
$repo  = $pkg.build.publish[0].repo

if ($Version -ne "") {
    Write-Host ">> Updating package.json version to $Version ..." -ForegroundColor Cyan
    $pkg.version = $Version
    $pkg | ConvertTo-Json -Depth 10 | Set-Content $pkgPath -Encoding UTF8
} else {
    $Version = $pkg.version
}

$tag = "v$Version"
Write-Host ">> Building Kafi Al-Khat POS $tag ..." -ForegroundColor Cyan
npm.cmd run dist:win
if ($LASTEXITCODE -ne 0) { throw "Build failed!" }

$releaseDir = Join-Path $PSScriptRoot "release"
$setupExe   = Join-Path $releaseDir "Kafi-AlKhat-POS-Setup-$Version.exe"
$blockmap   = Join-Path $releaseDir "Kafi-AlKhat-POS-Setup-$Version.exe.blockmap"
$latestYml  = Join-Path $releaseDir "latest.yml"

if (!(Test-Path $setupExe))  { throw "Setup exe not found: $setupExe" }
if (!(Test-Path $latestYml)) { throw "latest.yml not found: $latestYml" }

Write-Host ">> Checking GitHub repository $owner/$repo ..." -ForegroundColor Cyan
$repoExists = $true
try {
    gh repo view "$owner/$repo" *> $null
    if ($LASTEXITCODE -ne 0) { $repoExists = $false }
} catch {
    $repoExists = $false
}

if (!$repoExists) {
    Write-Host ">> Creating public GitHub repository $owner/$repo for auto-updates ..." -ForegroundColor Yellow
    gh repo create "$owner/$repo" --public --description "منظومة مبيعات كافي الخط — التحديثات التلقائية"
}

Write-Host ">> Publishing GitHub Release $tag ..." -ForegroundColor Green
$files = @($setupExe, $latestYml)
if (Test-Path $blockmap) { $files += $blockmap }

# Delete existing release with same tag if re-publishing
gh release delete $tag --repo "$owner/$repo" -y 2>$null | Out-Null

gh release create $tag $files `
    --repo "$owner/$repo" `
    --title "كافي الخط — الإصدار $tag" `
    --notes $Notes

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "  تم نشر الإصدار $tag بنجاح على GitHub!" -ForegroundColor Green
Write-Host "  الرابط: https://github.com/$owner/$repo/releases/tag/$tag" -ForegroundColor Green
Write-Host "  سيتم إشعار جميع أجهزة كافي الخط بالتحديث تلقائياً." -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
