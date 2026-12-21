# Builds the mdv desktop app, installs it per-user (no admin) and registers it for Markdown files.
#   .\install.ps1              build, install / update
#   .\install.ps1 -NoBuild     install the last build
#   .\install.ps1 -Uninstall   remove
param([switch]$Uninstall, [switch]$NoBuild)
$ErrorActionPreference = 'Stop'

$dest     = Join-Path $env:LOCALAPPDATA 'Programs\mdv'
$exe      = Join-Path $dest 'MDV.exe'
$prog     = 'mdv.markdown'
$exts     = '.md', '.markdown'
$cls      = 'HKCU:\Software\Classes'
$shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'MDV.lnk'
$desktop  = Join-Path $PSScriptRoot 'src\apps\desktop'
$version  = (Get-Content (Join-Path $desktop 'package.json') -Raw | ConvertFrom-Json).version
$unpacked = Join-Path $PSScriptRoot "dist\builds\desktop\$version\win-unpacked"

$running = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($dest, 'OrdinalIgnoreCase') }
if ($running) { Write-Warning 'mdv is running from the install folder - close its windows first.'; exit 1 }

if ($Uninstall) {
    $exts += '.mdown', '.mkd', '.mdx'   # registered by older versions
    Remove-Item "$cls\$prog", "$cls\Applications\MDV.exe", "$cls\Applications\mdv.exe" -Recurse -Force -ErrorAction SilentlyContinue
    foreach ($x in $exts) { Remove-ItemProperty "$cls\$x\OpenWithProgids" -Name $prog -ErrorAction SilentlyContinue }
    Remove-ItemProperty 'HKCU:\Software\RegisteredApplications' -Name mdv -ErrorAction SilentlyContinue
    Remove-Item 'HKCU:\Software\mdv' -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item $dest, $shortcut -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host 'mdv removed.'
    exit
}

# build: the renderer, main and preload bundles, then an unpacked Windows app
if (-not $NoBuild) {
    Push-Location $desktop
    try {
        npx electron-vite build
        if ($LASTEXITCODE) { throw 'electron-vite build failed' }
        # Electron is hoisted to the workspace root, where electron-builder cannot find its version.
        $electron = node -p "require('electron/package.json').version"
        npx electron-builder --config electron-builder.yml --win --dir "-c.electronVersion=$electron"
        if ($LASTEXITCODE) { throw 'electron-builder failed' }
    } finally { Pop-Location }
}
if (-not (Test-Path (Join-Path $unpacked 'MDV.exe'))) { throw "No build at $unpacked - run without -NoBuild." }

# copy: replace whatever was installed before, the old single-window mdv included
if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item (Join-Path $unpacked '*') $dest -Recurse -Force

function Set-Key($path, $value, $name = '(default)') {
    if (-not (Test-Path $path)) { New-Item $path -Force | Out-Null }
    if ($name -eq '(default)') { Set-Item $path -Value $value } else { New-ItemProperty $path -Name $name -Value $value -Force | Out-Null }
}

# file associations: same ProgId the old mdv used, so existing "always open with" choices carry over
Remove-Item "$cls\Applications\mdv.exe" -Recurse -Force -ErrorAction SilentlyContinue
$cmd = "`"$exe`" `"%1`""
Set-Key "$cls\$prog" 'Markdown document'
Set-Key "$cls\$prog\DefaultIcon" "`"$exe`",0"
Set-Key "$cls\$prog\shell\open\command" $cmd
Set-Key "$cls\Applications\MDV.exe" 'MDV' 'FriendlyAppName'
Set-Key "$cls\Applications\MDV.exe\shell\open\command" $cmd
foreach ($x in $exts) {
    Set-Key "$cls\$x\OpenWithProgids" '' $prog
    Set-Key "$cls\Applications\MDV.exe\SupportedTypes" '' $x
    Set-Key 'HKCU:\Software\mdv\Capabilities\FileAssociations' $prog $x
}
Set-Key 'HKCU:\Software\mdv\Capabilities' 'MDV' 'ApplicationName'
Set-Key 'HKCU:\Software\mdv\Capabilities' 'Markdown editor with preview, outline and a graph of your notes' 'ApplicationDescription'
Set-Key 'HKCU:\Software\RegisteredApplications' 'Software\mdv\Capabilities' 'mdv'

# Start menu
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut($shortcut)
$link.TargetPath = $exe
$link.WorkingDirectory = $dest
$link.Save()

# tell Explorer associations changed
Add-Type -Namespace W -Name S -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, IntPtr a, IntPtr b);'
[W.S]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)

Write-Host "mdv $version installed to $dest"
