# Builds mdv, installs it per-user (no admin) and registers it for Markdown files.
#   .\install.ps1            install / update
#   .\install.ps1 -Uninstall remove
param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'

$dest  = Join-Path $env:LOCALAPPDATA 'Programs\mdv'
$exe   = Join-Path $dest 'mdv.exe'
$prog  = 'mdv.markdown'
$exts  = '.md', '.markdown', '.mdown', '.mkd', '.mdx'
$cls   = 'HKCU:\Software\Classes'

Get-Process mdv -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe } | ForEach-Object {
    Write-Warning 'mdv is running from the install folder - close its windows first.'; exit 1
}

if ($Uninstall) {
    Remove-Item "$cls\$prog", "$cls\Applications\mdv.exe" -Recurse -Force -ErrorAction SilentlyContinue
    foreach ($x in $exts) { Remove-ItemProperty "$cls\$x\OpenWithProgids" -Name $prog -ErrorAction SilentlyContinue }
    Remove-ItemProperty 'HKCU:\Software\RegisteredApplications' -Name mdv -ErrorAction SilentlyContinue
    Remove-Item 'HKCU:\Software\mdv' -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item $dest -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host 'mdv removed.'
    exit
}

# build
$out = Join-Path $PSScriptRoot 'build'
dotnet build (Join-Path $PSScriptRoot 'src') -c Release -o $out --nologo -v q | Out-Null
if ($LASTEXITCODE) { throw 'build failed (run: dotnet build src)' }

# copy (only what's needed at runtime)
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item "$out\mdv.exe", "$out\mdv.exe.config", "$out\mdv.ico", "$out\Microsoft.Web.WebView2.Core.dll",
          "$out\Microsoft.Web.WebView2.WinForms.dll", "$out\WebView2Loader.dll" $dest -Force
Copy-Item "$out\web" $dest -Recurse -Force

function Set-Key($path, $value, $name = '(default)') {
    if (-not (Test-Path $path)) { New-Item $path -Force | Out-Null }
    if ($name -eq '(default)') { Set-Item $path -Value $value } else { New-ItemProperty $path -Name $name -Value $value -Force | Out-Null }
}

$cmd = "`"$exe`" `"%1`""
Set-Key "$cls\$prog" 'Markdown document'
Set-Key "$cls\$prog\DefaultIcon" "$dest\mdv.ico"
Set-Key "$cls\$prog\shell\open\command" $cmd
Set-Key "$cls\Applications\mdv.exe" 'mdv' 'FriendlyAppName'
Set-Key "$cls\Applications\mdv.exe\shell\open\command" $cmd
foreach ($x in $exts) {
    Set-Key "$cls\$x\OpenWithProgids" '' $prog
    Set-Key "$cls\Applications\mdv.exe\SupportedTypes" '' $x
    Set-Key 'HKCU:\Software\mdv\Capabilities\FileAssociations' $prog $x
}
Set-Key 'HKCU:\Software\mdv\Capabilities' 'mdv' 'ApplicationName'
Set-Key 'HKCU:\Software\mdv\Capabilities' 'Tiny Markdown viewer/editor' 'ApplicationDescription'
Set-Key 'HKCU:\Software\RegisteredApplications' 'Software\mdv\Capabilities' 'mdv'

# tell Explorer associations changed
Add-Type -Namespace W -Name S -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, IntPtr a, IntPtr b);'
[W.S]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)

Write-Host "Installed to $dest"
Write-Host 'Windows needs one click to make it the default: right-click any .md > Open with > Choose another app > mdv > "Always use this app".'
