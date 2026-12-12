// SPDX-License-Identifier: GPL-2.0-or-later
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class SnowPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings;   // mantener vivo mientras la ventana exista
        window.set_default_size(560, 720);

        const page = new Adw.PreferencesPage({title: 'Nieve', icon_name: 'weather-snow-symbolic'});
        window.add(page);

        const switchRow = (key, title, subtitle = '') => {
            const row = new Adw.SwitchRow({title, subtitle});
            settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
            return row;
        };
        const spinRow = (key, title, subtitle, min, max, step, digits = 0) => {
            const row = Adw.SpinRow.new_with_range(min, max, step);
            row.set({title, subtitle, digits});
            settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
            return row;
        };

        // General
        const general = new Adw.PreferencesGroup({title: 'General'});
        page.add(general);
        general.add(switchRow('enabled', 'Nieve activada'));
        general.add(spinRow('snow-amount', 'Cantidad de nieve',
            'Porcentaje respecto a la densidad normal', 0, 500, 10));
        general.add(spinRow('glyph-chance', 'Copos ❄',
            'Porcentaje de copos dibujados con forma de cristal', 0, 100, 1));
        general.add(spinRow('flake-size', 'Tamaño de los copos',
            'Multiplicador: 1 es el tamaño normal', 0.5, 4, 0.1, 1));

        // Movimiento
        const motion = new Adw.PreferencesGroup({title: 'Movimiento'});
        page.add(motion);
        motion.add(spinRow('fall-speed', 'Velocidad de caída',
            'Multiplicador: 1 es la velocidad normal', 0.2, 4, 0.1, 1));
        motion.add(spinRow('wind', 'Viento',
            'Fuerza máxima de las ráfagas, en píxeles por segundo', 0, 150, 5));
        motion.add(switchRow('flakes-behind-windows', 'Copos detrás de las ventanas',
            'Se ven a través de ventanas translúcidas. Si está apagado, los copos chocan con los costados de las ventanas'));

        // Acumulación
        const accum = new Adw.PreferencesGroup({title: 'Acumulación'});
        page.add(accum);
        accum.add(switchRow('accumulate-windows', 'Sobre las ventanas'));
        accum.add(switchRow('accumulate-floor', 'En la base de la pantalla'));
        accum.add(spinRow('accumulation', 'Rapidez de acumulación',
            'Multiplicador: 1 es lo normal', 0.1, 10, 0.1, 1));
        accum.add(spinRow('window-pile-max', 'Altura máxima sobre ventanas',
            'En píxeles', 5, 100, 1));
        accum.add(spinRow('floor-pile-max', 'Altura máxima en la base',
            'En píxeles', 5, 300, 5));

        // Restaurar
        const resetGroup = new Adw.PreferencesGroup();
        page.add(resetGroup);
        const reset = new Gtk.Button({
            label: 'Restaurar valores predeterminados',
            halign: Gtk.Align.CENTER,
            css_classes: ['pill'],
        });
        reset.connect('clicked', () => {
            for (const key of settings.settings_schema.list_keys()) {
                if (key !== 'enabled')
                    settings.reset(key);
            }
        });
        resetGroup.add(reset);
    }
}
