#!/usr/bin/env bash
# Genera el .zip publicable (extensions.gnome.org), sin el cargador de dev/.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
gnome-extensions pack --force --out-dir=dist \
    --extra-source=snow.js \
    --extra-source=quickToggle.js \
    --extra-source=LICENSE \
    --schema=schemas/org.gnome.shell.extensions.gnome-snow.gschema.xml
ls dist/*.zip
