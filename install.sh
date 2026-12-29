#!/bin/sh
# Install Glassify for the current user.
# Run from a checkout of this repository: ./install.sh
set -eu

UUID="glassify@auxdev2.github.io"
SRC=$(cd "$(dirname "$0")" && pwd)
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"

if ! command -v glib-compile-schemas >/dev/null 2>&1; then
    echo "glib-compile-schemas not found. On Arch: sudo pacman -S glib2" >&2
    exit 1
fi

rm -rf "$DEST"
mkdir -p "$DEST"
cp -r "$SRC/metadata.json" "$SRC/extension.js" "$SRC/prefs.js" "$SRC/lib.js" "$DEST/"
cp -r "$SRC/schemas" "$DEST/schemas"
glib-compile-schemas "$DEST/schemas"

echo "Installed to $DEST"
echo
echo "Now restart GNOME Shell:"
echo "  X11:     press Alt+F2, type r, press Enter"
echo "  Wayland: log out and back in"
echo
echo "Then turn it on:"
echo "  gnome-extensions enable $UUID"
