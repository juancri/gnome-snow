#!/usr/bin/env bash
# Recarga la extensión sin cerrar sesión (vale para snow.js y quickToggle.js;
# los cambios en extension.js o metadata.json requieren cerrar sesión).
set -euo pipefail
cd "$(dirname "$0")"
UUID=$(python3 -c 'import json;print(json.load(open("metadata.json"))["uuid"])')
glib-compile-schemas schemas
gnome-extensions disable "$UUID"
gnome-extensions enable "$UUID"
echo "Recargada. Errores: journalctl -f -o cat /usr/bin/gnome-shell"
