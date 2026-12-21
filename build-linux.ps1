# Builds the Linux x64 desktop app on Windows and packs it with its installer.
#   .\build-linux.ps1
# Result: dist\builds\desktop\<version>\mdv-<version>-linux-x64.tar.gz
# On the Linux machine: unpack it anywhere and run ./install.sh (per user, no root;
# makes mdv the default app for .md files).
$ErrorActionPreference = 'Stop'
# Node's deprecation notices go to stderr, which PowerShell 5.1 reads as a failure when output is captured.
$env:NODE_NO_WARNINGS = '1'

$desktop  = Join-Path $PSScriptRoot 'src\apps\desktop'
$version  = (Get-Content (Join-Path $desktop 'package.json') -Raw | ConvertFrom-Json).version
$out      = Join-Path $PSScriptRoot "dist\builds\desktop\$version"
$unpacked = Join-Path $out 'linux-unpacked'
$archive  = Join-Path $out "mdv-$version-linux-x64.tar.gz"

Push-Location $desktop
try {
    npx electron-vite build
    if ($LASTEXITCODE) { throw 'electron-vite build failed' }
    # Electron is hoisted to the workspace root, where electron-builder cannot find its version.
    $electron = node -p "require('electron/package.json').version"
    if (Test-Path $unpacked) { Remove-Item $unpacked -Recurse -Force }
    # No rebuild: a native module cannot be compiled for Linux here; its prebuilt binary is fetched below.
    npx electron-builder --config electron-builder.yml --linux dir --x64 "-c.electronVersion=$electron" "-c.npmRebuild=false"
    if ($LASTEXITCODE) { throw 'electron-builder failed' }

    # The Linux binding of better-sqlite3, for this Electron.
    $sqlite = Join-Path ([IO.Path]::GetTempPath()) "mdv-sqlite-linux-$electron"
    if (Test-Path $sqlite) { Remove-Item $sqlite -Recurse -Force }
    New-Item -ItemType Directory $sqlite | Out-Null
    Copy-Item (Join-Path $PSScriptRoot 'node_modules\better-sqlite3\package.json') $sqlite
    Push-Location $sqlite
    try {
        & (Join-Path $PSScriptRoot 'node_modules\.bin\prebuild-install.cmd') --platform linux --arch x64 --runtime electron --target $electron
        if ($LASTEXITCODE) { throw 'no prebuilt better-sqlite3 for Linux and this Electron' }
    } finally { Pop-Location }

    python (Join-Path $desktop 'scripts\package-linux.py') $unpacked (Join-Path $sqlite 'build\Release\better_sqlite3.node') $archive
    if ($LASTEXITCODE) { throw 'packing failed' }
} finally { Pop-Location }
