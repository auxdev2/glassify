// Glassify preferences: one slider per surface.
import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const WINDOW_KEY = 'window-transparency';
const PANEL_KEY = 'panel-transparency';

export default class GlassifyPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();

        const page = new Adw.PreferencesPage({
            title: 'Transparency',
            icon_name: 'preferences-desktop-appearance-symbolic',
        });

        const group = new Adw.PreferencesGroup({
            title: 'Transparency',
            description: 'Higher is more see-through. 0 leaves that surface solid.',
        });

        group.add(this._buildRow({
            title: 'Windows',
            subtitle: 'Application windows',
            key: WINDOW_KEY,
            settings,
        }));

        group.add(this._buildRow({
            title: 'Top bar',
            subtitle: 'The panel at the top of the screen',
            key: PANEL_KEY,
            settings,
        }));

        page.add(group);
        window.add(page);
        window.set_default_size(520, 320);
    }

    _buildRow({title, subtitle, key, settings}) {
        const adjustment = new Gtk.Adjustment({
            lower: 0,
            upper: 100,
            step_increment: 5,
            page_increment: 10,
            value: settings.get_int(key),
        });

        const row = new Adw.SpinRow({
            title,
            subtitle,
            adjustment,
            digits: 0,
        });

        adjustment.connect('value-changed', () => {
            const value = Math.round(adjustment.value);
            if (settings.get_int(key) !== value)
                settings.set_int(key, value);
        });

        return row;
    }
}
