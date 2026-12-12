// SPDX-License-Identifier: GPL-2.0-or-later
// Toggle "Nieve" en los Ajustes rápidos, con un menú que tiene un deslizador
// para la cantidad de nieve y accesos a limpiar la nieve y a las preferencias.

import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {QuickMenuToggle, SystemIndicator} from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {Slider} from 'resource:///org/gnome/shell/ui/slider.js';

const ICON = 'weather-snow-symbolic';

// Los tipos GObject no se pueden registrar dos veces con el mismo nombre. Como
// extension.js recarga este módulo (con ?v=... en la URL) al cambiar el
// archivo, cada versión registra sus clases con un sufijo propio.
const SUFFIX = (import.meta.url.match(/[?&]v=(\d+)/)?.[1]) ?? '0';
const MAX_AMOUNT = 500;   // igual al máximo de snow-amount en el esquema

const SnowToggle = GObject.registerClass({
    GTypeName: `GnomeSnowToggle_${SUFFIX}`,
}, class SnowToggle extends QuickMenuToggle {
    _init(extension, settings) {
        super._init({
            title: 'Nieve',
            iconName: ICON,
            toggleMode: true,
        });
        this._settings = settings;

        settings.bind('enabled', this, 'checked', Gio.SettingsBindFlags.DEFAULT);
        this.connect('destroy', () => Gio.Settings.unbind(this, 'checked'));

        this.menu.setHeader(ICON, 'Nieve');

        // Deslizador de cantidad
        const item = new PopupMenu.PopupBaseMenuItem({activate: false});
        item.add_child(new St.Icon({icon_name: ICON, style_class: 'popup-menu-icon'}));
        this._slider = new Slider(0);
        this._slider.x_expand = true;
        this._slider.accessible_name = 'Cantidad de nieve';
        item.add_child(this._slider);
        this.menu.addMenuItem(item);

        this._slider.connect('notify::value', () => {
            if (this._syncing)
                return;
            settings.set_double('snow-amount', Math.round(this._slider.value * MAX_AMOUNT));
        });
        settings.connectObject('changed::snow-amount', () => this._syncAmount(), this);
        this._syncAmount();

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.menu.addAction('Limpiar nieve acumulada', () => extension.clearSnow());
        this.menu.addAction('Preferencias', () => {
            Main.panel.closeQuickSettings?.();
            extension.openPreferences();
        });
    }

    _syncAmount() {
        const amount = this._settings.get_double('snow-amount');
        this._syncing = true;
        this._slider.value = amount / MAX_AMOUNT;
        this._syncing = false;
        this.subtitle = `${Math.round(amount)} %`;
    }
});

export const SnowIndicator = GObject.registerClass({
    GTypeName: `GnomeSnowIndicator_${SUFFIX}`,
}, class SnowIndicator extends SystemIndicator {
    _init(extension, settings) {
        super._init();
        this.quickSettingsItems.push(new SnowToggle(extension, settings));
    }

    destroy() {
        this.quickSettingsItems.forEach(item => item.destroy());
        super.destroy();
    }
});
