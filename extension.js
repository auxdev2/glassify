// Glassify: transparent windows and a transparent top bar for GNOME Shell.
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {applyWindowOpacity, panelStyleFor, restoreWindowOpacity} from './lib.js';

const WINDOW_KEY = 'window-transparency';
const PANEL_KEY = 'panel-transparency';

// The shell resets window opacity itself when a window finishes opening,
// leaving the overview, or being unminimized, so we re-apply on a slow timer
// as well as on the events we can hook.
const RESYNC_INTERVAL_MS = 800;
const RESYNC_DELAY_MS = 450;

const DEFAULTS = {
    [WINDOW_KEY]: 20,
    [PANEL_KEY]: 50,
};

export default class GlassifyExtension extends Extension {
    enable() {
        this._settings = this._loadSettings();
        this._settingsSignals = [];
        this._displaySignals = [];
        this._overviewSignals = [];
        this._resyncTimeoutId = 0;
        this._resyncIntervalId = 0;

        if (this._settings) {
            this._settingsSignals.push(
                this._settings.connect(`changed::${WINDOW_KEY}`, () => this._applyWindows()),
                this._settings.connect(`changed::${PANEL_KEY}`, () => this._applyPanel()));
        }

        this._displaySignals.push(
            global.display.connect('window-created', () => this._scheduleResync()),
            global.display.connect('restacked', () => this._applyWindows()));

        this._overviewSignals.push(
            Main.overview.connect('hiding', () => this._scheduleResync()));

        this._applyPanel();
        this._applyWindows();

        this._resyncIntervalId = GLib.timeout_add(
            GLib.PRIORITY_DEFAULT, RESYNC_INTERVAL_MS, () => {
                this._applyWindows();
                return GLib.SOURCE_CONTINUE;
            });
    }

    disable() {
        if (this._resyncIntervalId) {
            GLib.source_remove(this._resyncIntervalId);
            this._resyncIntervalId = 0;
        }

        if (this._resyncTimeoutId) {
            GLib.source_remove(this._resyncTimeoutId);
            this._resyncTimeoutId = 0;
        }

        for (const id of this._settingsSignals)
            this._settings?.disconnect(id);
        for (const id of this._displaySignals)
            global.display.disconnect(id);
        for (const id of this._overviewSignals)
            Main.overview.disconnect(id);

        this._settingsSignals = [];
        this._displaySignals = [];
        this._overviewSignals = [];

        restoreWindowOpacity(global.get_window_actors());

        if (Main.panel)
            Main.panel.set_style(null);

        this._settings = null;
    }

    _loadSettings() {
        try {
            return this.getSettings();
        } catch (error) {
            // Happens when the schema was not compiled during install; the
            // extension still works, just with the built-in defaults.
            console.warn(`Glassify: settings schema unavailable (${error.message})`);
            return null;
        }
    }

    _percent(key) {
        if (this._settings) {
            const value = this._settings.get_int(key);
            if (Number.isFinite(value))
                return value;
        }

        return DEFAULTS[key];
    }

    _applyWindows() {
        applyWindowOpacity(
            global.get_window_actors(),
            this._percent(WINDOW_KEY),
            window => window.get_window_type() === Meta.WindowType.NORMAL);
    }

    _applyPanel() {
        if (!Main.panel)
            return;

        Main.panel.set_style(panelStyleFor(this._percent(PANEL_KEY)));
    }

    _scheduleResync() {
        if (this._resyncTimeoutId)
            GLib.source_remove(this._resyncTimeoutId);

        this._resyncTimeoutId = GLib.timeout_add(
            GLib.PRIORITY_DEFAULT, RESYNC_DELAY_MS, () => {
                this._resyncTimeoutId = 0;
                this._applyWindows();
                return GLib.SOURCE_REMOVE;
            });
    }
}
