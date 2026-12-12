// SPDX-License-Identifier: GPL-2.0-or-later
// GNOME Snow: nieve al estilo xsnow para GNOME Shell (Wayland y X11).
//
//   snow.js         motor de la nieve (copos, montones, colisiones)
//   quickToggle.js  toggle y deslizador en los Ajustes rápidos
//   prefs.js        ventana de preferencias
//
// Este archivo es solo un cargador. Importa los demás módulos con la fecha de
// modificación en la URL (./snow.js?v=...): GNOME Shell guarda los módulos en
// caché por URL, así que al cambiar un archivo basta con desactivar y volver
// a activar la extensión (./reload.sh) para cargar la versión nueva, sin
// cerrar sesión. Si nada cambió, la URL es la misma y se reutiliza la caché.
// Los cambios en este archivo o en metadata.json sí requieren cerrar sesión.

import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const MODULES = ['snow.js', 'quickToggle.js'];

export default class SnowExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._snow = null;
        this._indicator = null;
        this._enabledId = 0;

        const token = this._token = Symbol('enable');
        this._loadModules().then(([{Snow}, {SnowIndicator}]) => {
            if (this._token !== token)   // se desactivó mientras cargaba
                return;
            this._Snow = Snow;
            this._indicator = new SnowIndicator(this, this._settings);
            Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
            this._enabledId = this._settings.connect('changed::enabled', () => this._sync());
            this._sync();
        }).catch(e => logError(e, `${this.uuid}: error al cargar los módulos`));
    }

    disable() {
        this._token = null;
        if (this._enabledId)
            this._settings.disconnect(this._enabledId);
        this._snow?.destroy();
        this._snow = null;
        this._indicator?.destroy();
        this._indicator = null;
        this._Snow = null;
        this._settings = null;
    }

    clearSnow() {
        this._snow?.clearAll();
    }

    _loadModules() {
        let version = 0;
        for (const name of MODULES) {
            const info = this.dir.get_child(name).query_info(
                'time::modified,time::modified-usec', Gio.FileQueryInfoFlags.NONE, null);
            const usec = info.get_attribute_uint64('time::modified') * 1e6 +
                info.get_attribute_uint32('time::modified-usec');
            version = Math.max(version, usec);
        }
        return Promise.all(MODULES.map(name => import(`./${name}?v=${version}`)));
    }

    _sync() {
        const on = this._settings.get_boolean('enabled');
        if (on && !this._snow) {
            this._snow = new this._Snow(this._settings);
        } else if (!on && this._snow) {
            this._snow.destroy();
            this._snow = null;
        }
    }
}
