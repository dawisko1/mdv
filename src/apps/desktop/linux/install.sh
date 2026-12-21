#!/bin/sh
# Installs mdv for the current user (no root) and makes it the default app for Markdown.
#   ./install.sh              install / update, from the folder this script is in
#   ./install.sh --uninstall  remove
# Writes report.txt next to itself: what was installed and what the desktop now opens .md with.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
report="$here/report.txt"
data="${XDG_DATA_HOME:-$HOME/.local/share}"
dest="$data/mdv"
bin="$HOME/.local/bin"
apps="$data/applications"
icons="$data/icons/hicolor/256x256/apps"
types="text/markdown text/x-markdown"

say() { echo "$*" | tee -a "$report"; }
: > "$report"

if [ "${1:-}" = "--uninstall" ]; then
  rm -rf "$dest" "$bin/mdv" "$apps/mdv.desktop" "$icons/mdv.png"
  command -v update-desktop-database >/dev/null && update-desktop-database "$apps" || true
  say "mdv removed"
  exit 0
fi

[ -x "$here/mdv/mdv" ] || { say "error: no app at $here/mdv"; exit 1; }

# The app: replaced whole, so nothing of an older version is left behind.
rm -rf "$dest.new"
cp -R "$here/mdv" "$dest.new"
# Without root the setuid helper cannot be set up, and Electron refuses to start
# with a helper that is not. Removed, Chromium uses the user-namespace sandbox,
# which Fedora allows to unprivileged users.
rm -f "$dest.new/chrome-sandbox"
rm -rf "$dest"
mv "$dest.new" "$dest"
say "app: $dest"

mkdir -p "$bin" "$apps" "$icons"
ln -sf "$dest/mdv" "$bin/mdv"
cp "$here/icon.png" "$icons/mdv.png"

# Without the setuid helper Chromium sandboxes itself in unprivileged user
# namespaces. Some distributions (Ubuntu 23.10 and later, through AppArmor)
# restrict those, and Electron then refuses to start; there the app has to run
# without Chromium's sandbox, which the report says.
flags=""
if [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" = "1" ]; then
  flags=" --no-sandbox"
  say "warning: this system restricts unprivileged user namespaces; mdv will run with --no-sandbox"
fi

cat > "$apps/mdv.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=MDV
GenericName=Markdown Editor
Comment=Markdown editor with preview, outline and a graph of your notes
Exec="$dest/mdv"$flags %F
Icon=mdv
Terminal=false
Categories=Office;TextEditor;Utility;
MimeType=text/markdown;text/x-markdown;
StartupWMClass=MDV
EOF
say "menu entry: $apps/mdv.desktop"

command -v update-desktop-database >/dev/null && update-desktop-database "$apps" || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q -t "$data/icons/hicolor" || true

# The default for .md files.
if command -v xdg-mime >/dev/null; then
  for type in $types; do
    xdg-mime default mdv.desktop "$type"
    say "default for $type: $(xdg-mime query default "$type")"
  done
else
  say "xdg-mime not found: choose mdv for .md files in your file manager"
fi

# What the app needs from the system and does not find.
missing=$(ldd "$dest/mdv" 2>/dev/null | grep "not found" || true)
if [ -n "$missing" ]; then
  say "missing libraries:"
  say "$missing"
else
  say "libraries: all found"
fi
say "installed"
