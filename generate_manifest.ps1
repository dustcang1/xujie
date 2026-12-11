param(
    [switch]$Push,
    [string]$Message = ""
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
if (-not $root) { $root = (Get-Location).Path }

# 读取 version.js 中的版本号
$verFile = Join-Path $root "version.js"
$verText = [System.IO.File]::ReadAllText($verFile, [System.Text.Encoding]::UTF8)
$version = "4.3"
if ($verText -match '(?i)version\s*=\s*["'']?([^"'';\r\n\s]+)') {
    $version = $matches[1]
}

# 读取 update.js 中的更新说明与 changelogId
$updFile = Join-Path $root "update.js"
$updText = [System.IO.File]::ReadAllText($updFile, [System.Text.Encoding]::UTF8)
$changelogId = "$version-$(Get-Date -Format 'yyyyMMdd')"
if ($updText -match 'changelogId\s*:\s*["'']([^"'']+)["'']') {
    $changelogId = $matches[1]
}
$notes = @()
if ($updText -match '(?s)intro\s*:\s*\[(.*?)\]') {
    $introBlock = $matches[1]
    foreach ($m in [regex]::Matches($introBlock, '"([^"]+)"')) {
        $notes += $m.Groups[1].Value
    }
}

# 扫描所有需要热更新的文件（排除开发脚本与 git 元数据）
$excludeNames = @("manifest.json", "generate_manifest.ps1", ".gitignore", ".DS_Store", "Thumbs.db")
$filesMap = [ordered]@{}
$allFiles = Get-ChildItem -Path $root -Recurse -File | Where-Object {
    $rel = $_.FullName.Substring($root.Length + 1).Replace("\", "/")
    if ($rel.StartsWith(".git/")) { return $false }
    if ($excludeNames -contains $_.Name) { return $false }
    if ($_.Name.EndsWith(".bak") -or $_.Name.EndsWith(".ps1") -or $_.Name.EndsWith(".bat")) { return $false }
    return $true
} | Sort-Object FullName

$sha = [System.Security.Cryptography.SHA256]::Create()
$totalSize = 0
foreach ($f in $allFiles) {
    $rel = $f.FullName.Substring($root.Length + 1).Replace("\", "/")
    $bytes = [System.IO.File]::ReadAllBytes($f.FullName)
    $hashBytes = $sha.ComputeHash($bytes)
    $hashHex = ([System.BitConverter]::ToString($hashBytes).Replace("-", "").ToLower()).Substring(0, 12)
    $filesMap[$rel] = [ordered]@{
        size = $f.Length
        hash = $hashHex
    }
    $totalSize += $f.Length
}
$sha.Dispose()

$manifest = [ordered]@{
    version     = $version
    changelogId = $changelogId
    updatedAt   = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    notes       = $notes
    files       = $filesMap
}

$json = $manifest | ConvertTo-Json -Depth 5
$outPath = Join-Path $root "manifest.json"
[System.IO.File]::WriteAllText($outPath, $json, [System.Text.UTF8Encoding]::new($false))
Write-Host ("Generated manifest.json: v{0}, {1} files, {2:N2} MB" -f $version, $filesMap.Count, ($totalSize / 1MB)) -ForegroundColor Green

if ($Push) {
    $gitExe = (Get-Command git -ErrorAction SilentlyContinue).Source
    if (-not $gitExe) {
        $gitExe = @("D:\Git\cmd\git.exe", "C:\Program Files\Git\cmd\git.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
    }
    if (-not $gitExe) {
        Write-Host "未检测到 git 命令，请先安装 Git 或手动将文件夹上传到 GitCode（dustcang/xujie）。" -ForegroundColor Yellow
        exit 1
    }
    Push-Location $root
    try {
        if (-not (Test-Path (Join-Path $root ".git"))) {
            & $gitExe init -b main
            & $gitExe remote add origin "https://gitcode.com/dustcang/xujie.git"
        }
        $remotes = & $gitExe remote
        if ($remotes -notcontains "github") {
            & $gitExe remote add github "https://github.com/dustcang1/xujie.git"
        }
        & $gitExe add -A
        $status = & $gitExe status --porcelain
        if ($status) {
            $msg = if ($Message) { $Message } else { "update v$version ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))" }
            & $gitExe commit -m $msg
        }
        Write-Host ">>> 正在推送到 GitCode (origin)..." -ForegroundColor Cyan
        & $gitExe push -u origin main
        Write-Host ">>> 正在推送到 GitHub (github)..." -ForegroundColor Cyan
        & $gitExe push -u github main
    } finally {
        Pop-Location
    }
}
