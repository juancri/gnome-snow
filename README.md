# GNOME Snow

Nieve al estilo xsnow para GNOME Shell 45+ (Wayland y X11). Los copos caen sobre
el escritorio y se acumulan encima de las ventanas y en la base de cada monitor.

- Por defecto los copos nunca pasan por delante del contenido de una ventana: si el viento
  los empuja contra un costado, chocan con el borde y siguen cayendo pegados a él.
  Con la opción "Copos detrás de las ventanas" caen por detrás, como en xsnow, y se
  ven a través de las ventanas translúcidas.
- La nieve sobre una ventana queda tapada por las ventanas que tenga encima.
- Si mueves o redimensionas una ventana, su nieve se cae.
- Si cierras una ventana, su nieve también se cae.
- Las ventanas maximizadas y en pantalla completa no acumulan nieve.
- La animación se pausa en el overview y cuando hay una ventana en pantalla completa.

## Instalación

Desde extensions.gnome.org (cuando esté publicada), o desde el código para
desarrollo:

```sh
./install.sh                     # instala en ~/.local/share/gnome-shell/extensions (modo desarrollo)
# En Wayland: cerrar sesión y volver a entrar (solo la primera vez)
gnome-extensions enable gnome-snow@juancri.com
```

## Desarrollo

`install.sh` crea la carpeta de la extensión con enlaces a este repositorio y
usa como `extension.js` el cargador de `dev/`. Ese cargador importa `snow.js` y
`quickToggle.js` con su fecha de modificación en la URL, así que después de
cambiar esos archivos o el esquema basta con:

```sh
./reload.sh
```

Los cambios en `extension.js`, `dev/extension.js` o `metadata.json` sí requieren
cerrar sesión. La ventana de preferencias (`prefs.js`) se carga de nuevo cada vez
que se abre.

Para probar sin tocar tu sesión, puedes abrir una shell anidada en una ventana
(necesita el paquete `mutter-devkit`):

```sh
dbus-run-session gnome-shell --devkit --wayland
```

Para generar el `.zip` publicable (sin el cargador de desarrollo):

```sh
./pack.sh                        # deja el archivo en dist/
```

Logs:

```sh
journalctl -f -o cat /usr/bin/gnome-shell
```

## Configuración

- **Ajustes rápidos** (menú de arriba a la derecha): toggle "Nieve" para encender
  o apagar. La flecha abre un deslizador de cantidad y las opciones "Limpiar nieve
  acumulada" y "Preferencias".
- **Preferencias** (`gnome-extensions prefs gnome-snow@juancri.com`): cantidad,
  tamaño de los copos, proporción de copos ❄, velocidad de caída, viento, dónde se
  acumula, rapidez de acumulación y altura máxima de los montones. Los cambios se
  aplican en vivo.

Los valores internos (tamaños base, ángulo de reposo de la nieve, etc.) están en
el objeto `K` al principio de `snow.js`.

## Archivos

- `extension.js`: activa y desactiva la extensión según el ajuste `enabled`.
- `dev/extension.js`: cargador con recarga en caliente, solo para desarrollo.
- `snow.js`: motor de la nieve (copos, montones, colisiones con ventanas).
- `quickToggle.js`: toggle y menú en los Ajustes rápidos.
- `prefs.js`: ventana de preferencias (libadwaita).
- `schemas/`: esquema GSettings. `install.sh` lo compila.
- `install.sh`, `reload.sh`, `pack.sh`: instalar para desarrollo, recargar y empaquetar.

## Licencia

GPL-2.0-or-later. Ver `LICENSE`.
