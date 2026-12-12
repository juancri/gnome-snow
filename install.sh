#!/usr/bin/env bash
# Instala la extensión para desarrollo en la carpeta de extensiones del usuario.
#
# Crea la carpeta con enlaces a los archivos del repositorio, salvo
# extension.js, que apunta al cargador de dev/ para poder recargar con
# ./reload.sh sin cerrar sesión (el extension.js real queda como
# extension-main.js). Para la versión publicable, usa ./pack.sh.
set -euo pipefail
SRC="$(cd "$(dirname "$0")" && pwd)"
UUID=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["uuid"])' "$SRC/metadata.json")
DEST="$HOME/.local/share/gnome-shell/extensions/$UUID"

glib-compile-schemas "$SRC/schemas"

# Quitar una instalación anterior: un enlace a la carpeta, o una carpeta que
# solo contiene enlaces.
if [ -L "$DEST" ]; then
    rm "$DEST"
elif [ -d "$DEST" ]; then
    if find "$DEST" -mindepth 1 -maxdepth 1 ! -type l | grep -q .; then
        echo "$DEST tiene archivos que no son enlaces; no la toco." >&2
        exit 1
    fi
    find "$DEST" -mindepth 1 -maxdepth 1 -type l -delete
    rmdir "$DEST"
fi

mkdir -p "$DEST"
for f in metadata.json snow.js quickToggle.js prefs.js schemas; do
    ln -s "$SRC/$f" "$DEST/$f"
done
ln -s "$SRC/extension.js" "$DEST/extension-main.js"
ln -s "$SRC/dev/extension.js" "$DEST/extension.js"

echo "Instalada (modo desarrollo) en $DEST"
echo "La primera vez hay que cerrar sesión y volver a entrar; luego:"
echo "  gnome-extensions enable $UUID"
