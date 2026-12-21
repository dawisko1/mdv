"""Packs the unpacked Linux build of mdv into a tarball an installer can run from.

    python package-linux.py <linux-unpacked> <better_sqlite3.node for linux> <out.tar.gz>

The archive holds install.sh, icon.png and the app under mdv/. Written with tarfile
because a tarball made on Windows otherwise loses every executable bit, and with
symbolic links stored as copies of their targets, because some unpackers refuse archives
that carry links. The SQLite binding the Windows build copied in is swapped for
the Linux one: electron-builder cannot rebuild a native module for another OS.
"""

import io
import os
import sys
import tarfile

HERE = os.path.dirname(os.path.abspath(__file__))
DESKTOP = os.path.dirname(HERE)
BINDING = 'resources/app.asar.unpacked/node_modules/better-sqlite3/build/Release/better_sqlite3.node'
EXECUTABLE = {'mdv', 'chrome_crashpad_handler', 'chrome-sandbox'}


def mode_of(relative: str) -> int:
    """Executable for programs and shared libraries, readable for everything else."""
    name = os.path.basename(relative)
    return 0o755 if name in EXECUTABLE or name.endswith('.so') or '.so.' in name else 0o644


def add_bytes(archive: tarfile.TarFile, name: str, data: bytes, mode: int) -> None:
    """Adds a file from memory."""
    info = tarfile.TarInfo(name)
    info.size = len(data)
    info.mode = mode
    archive.addfile(info, io.BytesIO(data))


def add_tree(archive: tarfile.TarFile, root: str, prefix: str, binding: str) -> None:
    """Adds the app folder, links resolved to copies and the SQLite binding swapped."""
    for folder, _dirs, files in os.walk(root):
        for file in sorted(files):
            path = os.path.join(folder, file)
            relative = os.path.relpath(path, root).replace(os.sep, '/')
            source = binding if relative == BINDING else os.path.realpath(path)
            with open(source, 'rb') as handle:
                add_bytes(archive, f'{prefix}/{relative}', handle.read(), mode_of(relative))


def main() -> None:
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    unpacked, binding, out = sys.argv[1:]
    if not os.path.isfile(os.path.join(unpacked, BINDING)):
        sys.exit(f'no SQLite binding at {BINDING} in {unpacked}')
    with open(os.path.join(DESKTOP, 'linux', 'install.sh'), 'rb') as handle:
        script = handle.read().replace(b'\r\n', b'\n')
    with open(os.path.join(DESKTOP, 'resources', 'icon.png'), 'rb') as handle:
        icon = handle.read()
    with tarfile.open(out, 'w:gz') as archive:
        add_bytes(archive, 'install.sh', script, 0o755)
        add_bytes(archive, 'icon.png', icon, 0o644)
        add_tree(archive, unpacked, 'mdv', binding)
    print(f'{out} ({os.path.getsize(out) // (1024 * 1024)} MB)')


if __name__ == '__main__':
    main()
