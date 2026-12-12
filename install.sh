#!/usr/bin/env bash
# Enlaza esta carpeta como extensión de GNOME Shell del usuario.
set -euo pipefail
UUID=$(python3 -c 'import json;print(json.load(open("metadata.json"))["uuid"])')
DEST="$HOME/.local/share/gnome-shell/extensions/$UUID"
mkdir -p "$(dirname "$DEST")"
ln -sfn "$(cd "$(dirname "$0")" && pwd)" "$DEST"
glib-compile-schemas "$(cd "$(dirname "$0")" && pwd)/schemas"
echo "Instalada en $DEST"
echo "En Wayland hay que cerrar sesión y volver a entrar la primera vez; luego:"
echo "  gnome-extensions enable $UUID"
