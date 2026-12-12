// SPDX-License-Identifier: GPL-2.0-or-later
// Motor de la nieve.
//
// Estructura:
//   - Una capa de copos (Clutter.Actor no reactivo) sobre las ventanas y bajo
//     el panel superior. Los copos son actores pequeños que se mueven con
//     translation_x/y, así que no fuerzan relayout.
//   - Un "Pile" (montón) por ventana: un St.DrawingArea dentro de
//     global.window_group, colocado justo encima del actor de su ventana en
//     el orden de apilamiento. Así una ventana que está más arriba tapa la
//     nieve de las que tiene debajo.
//   - Un Pile por monitor en la base de la pantalla, justo encima del fondo
//     de escritorio (debajo de todas las ventanas).
//
// Los parámetros que el usuario puede cambiar vienen de GSettings y se
// aplican en vivo; los internos están en K.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';
import Cairo from 'cairo';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const K = {
    baseDensity: 1 / 13,    // copos por píxel de ancho con cantidad = 100 %
    minSize: 2,             // diámetro de los copos-punto (px)
    maxSize: 6,
    fallSpeed: [30, 85],    // px/s, de los copos lejanos a los cercanos
    massScale: 1.6,         // cuánto aporta un copo con acumulación = 1
    column: 4,              // ancho de cada columna del montón (px)
    repose: 1.8,            // diferencia máxima de altura entre columnas vecinas
    minWindowWidth: 60,
    repaintInterval: 80,    // ms entre repintados de los montones
    maxTempFlakes: 300,     // tope de copos que caen al mover una ventana
};

const HOLD_TYPES = new Set([
    Meta.WindowType.NORMAL,
    Meta.WindowType.DIALOG,
    Meta.WindowType.MODAL_DIALOG,
    Meta.WindowType.UTILITY,
]);

const rand = (a, b) => a + Math.random() * (b - a);

// Un montón de nieve: un mapa de alturas por columnas, dibujado con Cairo.
class Pile {
    constructor(maxHeight) {
        this.maxHeight = maxHeight;
        this.x = 0;
        this.top = 0;
        this.width = 0;
        this.heights = new Float32Array(1);
        this.dirty = false;
        this.actor = new St.DrawingArea({reactive: false});
        this.actor.connect('repaint', area => this._repaint(area));
    }

    setGeometry(x, top, width) {
        x = Math.round(x);
        top = Math.round(top);
        width = Math.max(1, Math.round(width));
        const n = Math.max(1, Math.ceil(width / K.column));
        if (n !== this.heights.length)
            this.heights = new Float32Array(n);
        this.x = x;
        this.top = top;
        this.width = width;
        this.actor.set_position(x, top - this.maxHeight);
        this.actor.set_size(width, this.maxHeight);
        this.dirty = true;
    }

    setMaxHeight(h) {
        this.maxHeight = h;
        for (let i = 0; i < this.heights.length; i++)
            this.heights[i] = Math.min(this.heights[i], h);
        this.setGeometry(this.x, this.top, this.width);
    }

    sameGeometry(r) {
        return Math.round(r.x) === this.x &&
            Math.round(r.y) === this.top &&
            Math.round(r.width) === this.width;
    }

    contains(x) {
        return x >= this.x && x < this.x + this.width;
    }

    _col(x) {
        const c = Math.floor((x - this.x) / K.column);
        return Math.min(this.heights.length - 1, Math.max(0, c));
    }

    surfaceAt(x) {
        return this.top - this.heights[this._col(x)];
    }

    // Deposita nieve y la deja deslizar hasta que ninguna pendiente supera el
    // ángulo de reposo. Cada columna que cede nieve se vuelve a revisar, así
    // que no quedan agujas. Lo que se desliza más allá de los bordes se cae.
    add(x, amount) {
        const H = this.heights;
        const n = H.length;
        const max = this.maxHeight;
        const start = this._col(x);
        H[start] = Math.min(max, H[start] + amount);

        const stack = [start];
        for (let guard = 0; stack.length > 0 && guard < 20000; guard++) {
            const c = stack.pop();
            const left = c > 0 ? H[c - 1] : 0;
            const right = c < n - 1 ? H[c + 1] : 0;
            const dl = H[c] - left;
            const dr = H[c] - right;
            if (dl <= K.repose && dr <= K.repose)
                continue;

            let t;
            if (dl > dr)
                t = c - 1;
            else if (dr > dl)
                t = c + 1;
            else
                t = Math.random() < 0.5 ? c - 1 : c + 1;
            const move = (Math.max(dl, dr) - K.repose) / 2;
            H[c] -= move;
            stack.push(c);
            if (t >= 0 && t < n) {
                H[t] = Math.min(max, H[t] + move);
                stack.push(t);
            }
        }
        this.dirty = true;
    }

    clear() {
        this.heights.fill(0);
        this.dirty = true;
    }

    flush() {
        if (!this.dirty)
            return;
        this.dirty = false;
        this.actor.queue_repaint();
    }

    destroy() {
        this.actor.destroy();
    }

    _trace(cr, w, h) {
        const H = this.heights;
        const n = H.length;
        const col = K.column;
        let cx = 0, cy = h - H[0];
        cr.moveTo(cx, cy);
        for (let i = 0; i < n; i++) {
            const qx = Math.min(w, i * col + col / 2);
            const qy = h - H[i];
            let nx, ny;
            if (i + 1 < n) {
                nx = (qx + Math.min(w, (i + 1) * col + col / 2)) / 2;
                ny = (qy + h - H[i + 1]) / 2;
            } else {
                nx = w;
                ny = qy;
            }
            // Curva cuadrática (control en el punto de la columna) como cúbica.
            cr.curveTo(
                cx + 2 / 3 * (qx - cx), cy + 2 / 3 * (qy - cy),
                nx + 2 / 3 * (qx - nx), ny + 2 / 3 * (qy - ny),
                nx, ny);
            cx = nx;
            cy = ny;
        }
    }

    _repaint(area) {
        const cr = area.get_context();
        const [w, h] = area.get_surface_size();

        cr.save();
        cr.setOperator(Cairo.Operator.CLEAR);
        cr.paint();
        cr.restore();

        let max = 0;
        for (const v of this.heights)
            max = Math.max(max, v);

        if (max >= 0.5) {
            // Relleno
            cr.moveTo(0, h);
            this._trace(cr, w, h);
            cr.lineTo(w, h);
            cr.closePath();
            const grad = new Cairo.LinearGradient(0, h - max, 0, h);
            grad.addColorStopRGBA(0, 1, 1, 1, 0.98);
            grad.addColorStopRGBA(1, 0.85, 0.89, 0.96, 0.98);
            cr.setSource(grad);
            cr.fill();

            // Borde superior, para que se vea sobre fondos claros
            this._trace(cr, w, h);
            cr.setSourceRGBA(0.5, 0.58, 0.72, 0.6);
            cr.setLineWidth(1);
            cr.stroke();
        }
        cr.$dispose();
    }
}

export class Snow {
    constructor(settings) {
        this._settings = settings;
        this._readConfig();

        this._flakes = [];
        this._tempCount = 0;
        this._piles = new Map();   // Meta.Window -> Pile
        this._floors = [];
        this._signals = [];
        this._time = 0;
        this._last = 0;
        this._lastPaint = 0;

        this._layer = new Clutter.Actor({reactive: false, name: 'gnome-snow-flakes'});

        this._floorGroup = new Clutter.Actor({reactive: false, name: 'gnome-snow-floor'});
        this._floorGroup.visible = this._cfg.onFloor;
        global.window_group.add_child(this._floorGroup);
        this._placeLayer();

        this._onMonitorsChanged();

        this._timeline = new Clutter.Timeline({
            actor: this._layer,
            duration: 1000,
            repeat_count: -1,
        });
        this._timeline.connect('new-frame', () => this._tick());

        // Al cerrar la sesión GNOME destruye la interfaz (y con ella nuestros
        // copos) antes de desactivar la extensión: no seguir animando.
        this._layer.connect('destroy', () => {
            this._dead = true;
            this._timeline?.stop();
        });

        this._connect(settings, 'changed', (_s, key) => this._onSettingChanged(key));
        this._connect(Main.layoutManager, 'monitors-changed', () => this._onMonitorsChanged());
        this._connect(Main.overview, 'showing', () => this._updateRunning());
        this._connect(Main.overview, 'hidden', () => this._updateRunning());
        this._connect(global.display, 'in-fullscreen-changed', () => this._updateRunning());

        this._updateRunning();
    }

    destroy() {
        for (const [obj, id] of this._signals)
            obj.disconnect(id);
        this._signals = [];

        this._timeline.stop();
        this._timeline = null;

        // Si la interfaz ya se destruyó (cierre de sesión), los actores ya no existen.
        if (this._dead)
            return;

        this._destroyWindowPiles();
        for (const pile of this._floors)
            pile.destroy();
        this._floors = [];

        this._floorGroup.destroy();
        this._layer.destroy();   // destruye también los copos
        this._flakes = [];
    }

    clearAll() {
        for (const pile of this._piles.values())
            pile.clear();
        for (const pile of this._floors)
            pile.clear();
        this._flushAll();
    }

    _connect(obj, signal, cb) {
        this._signals.push([obj, obj.connect(signal, cb)]);
    }

    // ---- Configuración ----

    _readConfig() {
        const s = this._settings;
        this._cfg = {
            amount: s.get_double('snow-amount') / 100,
            glyphChance: s.get_double('glyph-chance') / 100,
            size: s.get_double('flake-size'),
            speed: s.get_double('fall-speed'),
            wind: s.get_double('wind'),
            onWindows: s.get_boolean('accumulate-windows'),
            onFloor: s.get_boolean('accumulate-floor'),
            behind: s.get_boolean('flakes-behind-windows'),
            accumulation: s.get_double('accumulation'),
            windowPileMax: s.get_double('window-pile-max'),
            floorPileMax: s.get_double('floor-pile-max'),
        };
    }

    _onSettingChanged(key) {
        this._readConfig();
        const c = this._cfg;
        switch (key) {
        case 'snow-amount':
            this._syncFlakeCount();
            break;
        case 'glyph-chance':
        case 'flake-size':
            for (const f of this._flakes.filter(fl => !fl.temp))
                this._removeFlake(f);
            this._syncFlakeCount();
            break;
        case 'flakes-behind-windows':
            this._placeLayer();
            break;
        case 'accumulate-windows':
            if (!c.onWindows)
                this._destroyWindowPiles();
            break;
        case 'accumulate-floor':
            this._floorGroup.visible = c.onFloor;
            if (!c.onFloor)
                this._floors.forEach(p => p.clear());
            break;
        case 'window-pile-max':
            for (const pile of this._piles.values())
                pile.setMaxHeight(c.windowPileMax);
            break;
        case 'floor-pile-max':
            for (const pile of this._floors)
                pile.setMaxHeight(c.floorPileMax);
            break;
        }
        this._flushAll();
    }

    _updateRunning() {
        const nMonitors = global.display.get_n_monitors();
        let fullscreen = false;
        for (let i = 0; i < nMonitors; i++)
            fullscreen ||= global.display.get_monitor_in_fullscreen(i);

        if (Main.overview.visible || fullscreen) {
            this._timeline.stop();
            this._layer.hide();
        } else {
            this._layer.show();
            this._last = 0;
            this._timeline.start();
        }
    }

    _onMonitorsChanged() {
        this._layer.set_size(global.stage.width, global.stage.height);

        for (const pile of this._floors)
            pile.destroy();
        this._floors = Main.layoutManager.monitors.map(m => {
            const pile = new Pile(this._cfg.floorPileMax);
            this._floorGroup.add_child(pile.actor);
            pile.setGeometry(m.x, m.y + m.height, m.width);
            return pile;
        });

        this._syncFlakeCount();
    }

    _syncFlakeCount() {
        const target = Math.round(global.stage.width * K.baseDensity * this._cfg.amount);
        const permanent = this._flakes.filter(f => !f.temp);
        for (let i = permanent.length; i < target; i++)
            this._respawn(this._createFlake(), false);
        for (let i = target; i < permanent.length; i++)
            this._removeFlake(permanent[i]);
    }

    _flushAll() {
        for (const pile of this._piles.values())
            pile.flush();
        for (const pile of this._floors)
            pile.flush();
    }

    // ---- Copos ----

    _createFlake(temp = false) {
        const glyph = !temp && Math.random() < this._cfg.glyphChance;
        const f = {temp, glyph, x: 0, y: 0, spin: 0};
        if (glyph) {
            f.size = rand(9, 16) * this._cfg.size;
            f.actor = new St.Label({
                text: '❄',
                style: `font-size: ${f.size.toFixed(1)}px; color: rgba(255,255,255,0.95);` +
                    'text-shadow: 0 0 2px rgba(50,70,100,0.6);',
            });
            f.actor.set_pivot_point(0.5, 0.5);
            f.spin = rand(-50, 50);
            f.depth = 1;
            f.halfH = f.size * 0.65;   // la línea de texto es más alta que el glifo
        } else {
            const base = temp ? rand(2, 5) : rand(K.minSize, K.maxSize);
            f.size = Math.max(1, Math.round(base * this._cfg.size));
            f.actor = new St.Widget({
                style: `border-radius: ${f.size}px; background-color: rgba(255,255,255,0.95);` +
                    'box-shadow: 0 0 2px rgba(40,60,90,0.55);',
            });
            f.actor.set_size(f.size, f.size);
            f.depth = (base - K.minSize) / (K.maxSize - K.minSize);
            f.halfH = f.size / 2;
        }
        f.mass = (glyph ? 40 : f.size * f.size) * K.massScale / K.column;
        f.actor.opacity = Math.round(140 + 115 * Math.min(1, Math.max(0, f.depth)));
        f.swayAmp = rand(5, 25);
        f.swayFreq = rand(0.4, 1.4);
        f.phase = rand(0, Math.PI * 2);
        f.vy = 0;
        this._layer.add_child(f.actor);
        this._flakes.push(f);
        if (temp)
            this._tempCount++;
        return f;
    }

    _respawn(f, atTop) {
        const [lo, hi] = K.fallSpeed;
        f.x = rand(0, global.stage.width);
        f.y = atTop ? -rand(10, 80) : rand(-50, global.stage.height);
        f.vy = (lo + (hi - lo) * f.depth) * rand(0.85, 1.15);
    }

    _removeFlake(f) {
        const i = this._flakes.indexOf(f);
        if (i >= 0)
            this._flakes.splice(i, 1);
        if (f.temp)
            this._tempCount--;
        f.actor.destroy();
    }

    // Cuando una ventana se mueve o se cierra, su nieve cae como copos.
    _shakeOff(pile) {
        const H = pile.heights;
        let total = 0;
        for (const h of H)
            total += h;
        const ideal = total * K.column / 10;
        const budget = Math.min(ideal, K.maxTempFlakes - this._tempCount);
        if (budget < 1)
            return;
        const scale = budget / ideal;
        for (let c = 0; c < H.length; c++) {
            const expected = H[c] * K.column / 10 * scale;
            let count = Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0);
            while (count-- > 0) {
                const f = this._createFlake(true);
                f.x = pile.x + c * K.column + rand(0, K.column);
                f.y = pile.top - rand(0, H[c]);
                f.vy = rand(0, 60);
                f.depth = 0.5;
            }
        }
    }

    // ---- Ventanas ----

    _destroyWindowPiles() {
        for (const pile of this._piles.values())
            pile.destroy();
        this._piles.clear();
    }

    // Devuelve las ventanas visibles, de abajo hacia arriba, y sincroniza
    // los montones con ellas.
    _syncWindows() {
        const ws = global.workspace_manager.get_active_workspace();
        const alive = new Set();
        const holding = new Set();
        const wins = [];

        for (const wa of global.get_window_actors()) {
            const mw = wa.meta_window;
            if (!mw)
                continue;
            alive.add(mw);
            if (mw.minimized || !wa.visible || !mw.located_on_workspace(ws))
                continue;
            if (!HOLD_TYPES.has(mw.get_window_type()))
                continue;

            const rect = mw.get_frame_rect();
            // Copia en un objeto JS plano: se consulta por cada copo en cada
            // cuadro, y leer propiedades de un objeto GI es mucho más lento.
            const entry = {x: rect.x, y: rect.y, w: rect.width, h: rect.height, pile: null};
            wins.push(entry);

            // Ventanas maximizadas o en pantalla completa no acumulan: su borde
            // superior queda bajo el panel o fuera de la pantalla.
            if (!this._cfg.onWindows)
                continue;
            const workArea = mw.get_work_area_current_monitor();
            if (mw.is_fullscreen() || rect.y <= workArea.y + 2 || rect.width < K.minWindowWidth)
                continue;

            let pile = this._piles.get(mw);
            if (!pile) {
                pile = new Pile(this._cfg.windowPileMax);
                pile.setGeometry(rect.x, rect.y, rect.width);
                this._piles.set(mw, pile);
            } else if (!pile.sameGeometry(rect)) {
                if (pile.actor.visible && pile.actor.get_parent())
                    this._shakeOff(pile);
                pile.clear();
                pile.setGeometry(rect.x, rect.y, rect.width);
            }

            const parent = wa.get_parent();
            if (pile.actor.get_parent() !== parent) {
                pile.actor.get_parent()?.remove_child(pile.actor);
                parent.add_child(pile.actor);
            }
            // Mutter reordena los hijos de window_group al reapilar ventanas;
            // volvemos a dejar el montón justo encima de su ventana.
            if (pile.actor.get_previous_sibling() !== wa)
                parent.set_child_above_sibling(pile.actor, wa);
            pile.actor.show();

            holding.add(mw);
            entry.pile = pile;
        }

        for (const [mw, pile] of this._piles) {
            if (!alive.has(mw)) {
                if (pile.actor.visible)
                    this._shakeOff(pile);
                pile.destroy();
                this._piles.delete(mw);
            } else if (!holding.has(mw)) {
                pile.actor.hide();
            }
        }
        return wins;
    }

    // Delante de las ventanas (bajo el panel), o detrás de ellas (justo encima
    // de la nieve de la base) para que se vea a través de ventanas translúcidas.
    _placeLayer() {
        const parent = this._cfg.behind ? global.window_group : Main.layoutManager.uiGroup;
        if (this._layer.get_parent() !== parent) {
            this._layer.get_parent()?.remove_child(this._layer);
            parent.add_child(this._layer);
        }
        if (!this._cfg.behind)
            parent.set_child_above_sibling(this._layer, global.window_group);
        this._ensureStacking();
    }

    // Mutter reordena los hijos de window_group al reapilar ventanas (deja el
    // fondo abajo y las ventanas encima); devolvemos nuestros actores a su sitio.
    _ensureStacking() {
        this._ensureFloorStacking();
        if (this._cfg.behind && this._layer.get_previous_sibling() !== this._floorGroup)
            global.window_group.set_child_above_sibling(this._layer, this._floorGroup);
    }

    _ensureFloorStacking() {
        const group = global.window_group;
        const bg = Main.layoutManager._backgroundGroup;
        if (bg && bg.get_parent() === group) {
            if (this._floorGroup.get_previous_sibling() !== bg)
                group.set_child_above_sibling(this._floorGroup, bg);
        } else if (group.get_first_child() !== this._floorGroup) {
            group.set_child_below_sibling(this._floorGroup, null);
        }
    }

    _occluded(wins, index, x, y) {
        for (let j = index + 1; j < wins.length; j++) {
            const r = wins[j];
            if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)
                return true;
        }
        return false;
    }

    // La ventana visible más arriba que se solapa con un copo centrado en
    // (x, y) de medio ancho mx y media altura my. Usar el cuerpo completo del
    // copo, y no solo su centro, evita que asome sobre el borde de la ventana.
    _windowAt(wins, x, y, mx, my) {
        for (let i = wins.length - 1; i >= 0; i--) {
            const r = wins[i];
            if (x > r.x - mx && x < r.x + r.w + mx && y + my > r.y && y - my < r.y + r.h)
                return r;
        }
        return null;
    }

    // Impide que un copo entre en el área de una ventana. Si llega de lado,
    // choca con el borde y sigue cayendo pegado a él. Si cae sobre el borde
    // superior de una ventana que no acumula, desaparece. Si ya estaba dentro
    // (la ventana se abrió o se movió encima de él), también desaparece.
    // Devuelve false cuando el copo debe desaparecer.
    _collide(f, prevX, prevY, wins) {
        const mx = f.size / 2;
        const my = f.halfH;
        for (let pass = 0; pass < 3; pass++) {
            const r = this._windowAt(wins, f.x, f.y, mx, my);
            if (!r)
                return true;
            // Llega por arriba. Si la ventana acumula, el copo sigue hasta
            // posarse en el montón (mientras su centro no pase el borde; lo
            // tapa a lo sumo medio copo de nieve). Si no acumula, desaparece
            // justo al tocar el borde, sin asomar.
            const overTop = f.x >= r.x && f.x < r.x + r.w;
            if (overTop && r.pile && prevY <= r.y)
                return true;
            if (overTop && !r.pile && prevY + my <= r.y)
                return false;
            const wasInside = prevX > r.x - mx && prevX < r.x + r.w + mx &&
                prevY + my > r.y && prevY - my < r.y + r.h;
            if (wasInside)
                return false;
            f.x = prevX < r.x + r.w / 2 ? r.x - mx : r.x + r.w + mx;
        }
        return !this._windowAt(wins, f.x, f.y, mx, my);
    }

    _tryLand(f, prevY, wins) {
        const x = f.x;
        const amount = f.mass * this._cfg.accumulation;
        for (let i = wins.length - 1; i >= 0; i--) {
            const pile = wins[i].pile;
            if (!pile || !pile.contains(x))
                continue;
            const sy = pile.surfaceAt(x);
            if (prevY <= sy && f.y >= sy && !this._occluded(wins, i, x, sy)) {
                pile.add(x, amount);
                return true;
            }
        }
        if (!this._cfg.onFloor)
            return false;
        for (const floor of this._floors) {
            if (!floor.contains(x))
                continue;
            if (f.y >= floor.surfaceAt(x)) {
                floor.add(x, amount);
                return true;
            }
            break;
        }
        return false;
    }

    // ---- Bucle principal ----

    _tick() {
        if (this._dead)
            return;
        const now = GLib.get_monotonic_time();
        const dt = this._last ? Math.min((now - this._last) / 1e6, 0.1) : 1 / 60;
        this._last = now;
        this._time += dt;
        const t = this._time;
        const cfg = this._cfg;

        const wins = this._syncWindows();
        this._ensureStacking();

        const wind = cfg.wind * (0.7 * Math.sin(t * 0.05) + 0.3 * Math.sin(t * 0.17 + 1.3));
        const W = global.stage.width;
        const H = global.stage.height;

        for (let i = this._flakes.length - 1; i >= 0; i--) {
            const f = this._flakes[i];
            const prevX = f.x;
            const prevY = f.y;
            if (f.temp) {
                f.vy = Math.min(f.vy + 500 * dt, 450);
                f.y += f.vy * dt;
            } else {
                f.y += f.vy * cfg.speed * dt;
            }
            f.x += (wind * (0.4 + f.depth) + Math.cos(t * f.swayFreq + f.phase) * f.swayAmp) * dt;
            if (f.x < -20)
                f.x += W + 40;
            else if (f.x > W + 20)
                f.x -= W + 40;

            // Detrás de las ventanas no hace falta esquivarlas: ellas tapan los copos.
            if (this._tryLand(f, prevY, wins) || f.y > H + 20 ||
                (!cfg.behind && !this._collide(f, prevX, prevY, wins))) {
                if (f.temp) {
                    this._removeFlake(f);
                    continue;
                }
                this._respawn(f, true);
            }

            f.actor.translation_x = f.x - f.size / 2;
            f.actor.translation_y = f.y - f.halfH;
            if (f.spin)
                f.actor.rotation_angle_z += f.spin * dt;
        }

        if (now - this._lastPaint >= K.repaintInterval * 1000) {
            this._lastPaint = now;
            this._flushAll();
        }
    }
}
