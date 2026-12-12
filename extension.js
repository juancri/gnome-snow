// SPDX-License-Identifier: GPL-2.0-or-later
// GNOME Snow: nieve al estilo xsnow para GNOME Shell (Wayland y X11).
//
//   snow.js         motor de la nieve (copos, montones, colisiones)
//   quickToggle.js  toggle y deslizador en los Ajustes rápidos
//   prefs.js        ventana de preferencias

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {Snow} from './snow.js';
import {SnowIndicator} from './quickToggle.js';

export default class SnowExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._snow = null;
        this._indicator = null;
        this._enabledId = 0;

        // _modules() puede devolver una promesa (ver dev/extension.js); si la
        // extensión se desactiva mientras carga, no se hace nada.
        const token = this._token = Symbol('enable');
        Promise.resolve(this._modules()).then(modules => {
            if (this._token !== token)
                return;
            this._Snow = modules.Snow;
            this._indicator = new modules.SnowIndicator(this, this._settings);
            Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
            this._enabledId = this._settings.connect('changed::enabled', () => this._sync());
            this._sync();
        }).catch(e => logError(e, `${this.uuid}: error al iniciar`));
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

    _modules() {
        return {Snow, SnowIndicator};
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
