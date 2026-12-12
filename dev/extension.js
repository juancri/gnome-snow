// SPDX-License-Identifier: GPL-2.0-or-later
// Cargador solo para desarrollo; no forma parte de la extensión publicada.
//
// install.sh lo instala como extension.js, con el extension.js real enlazado
// como extension-main.js. Importa snow.js y quickToggle.js con su fecha de
// modificación en la URL (./snow.js?v=...): GNOME Shell guarda los módulos en
// caché por URL, así que al cambiar esos archivos basta con ./reload.sh para
// cargar la versión nueva, sin cerrar sesión. Si nada cambió, la URL es la
// misma y se reutiliza la caché. Los cambios en extension.js, en este archivo
// o en metadata.json sí requieren cerrar sesión.

import Gio from 'gi://Gio';

import SnowExtension from './extension-main.js';

const MODULES = ['snow.js', 'quickToggle.js'];

export default class SnowDevExtension extends SnowExtension {
    async _modules() {
        let version = 0;
        for (const name of MODULES) {
            const info = this.dir.get_child(name).query_info(
                'time::modified,time::modified-usec', Gio.FileQueryInfoFlags.NONE, null);
            const usec = info.get_attribute_uint64('time::modified') * 1e6 +
                info.get_attribute_uint32('time::modified-usec');
            version = Math.max(version, usec);
        }
        const [{Snow}, {SnowIndicator}] = await Promise.all(
            MODULES.map(name => import(`./${name}?v=${version}`)));
        return {Snow, SnowIndicator};
    }
}
