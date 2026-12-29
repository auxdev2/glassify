// Runs extension.js against a fake GNOME Shell so the glue (enable, settings,
// resync, disable) is exercised outside a real session.
//
// Run with: node --test test-extension.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const repoDir = resolve('.');
const stubDir = mkdtempSync(join(tmpdir(), 'glassify-stubs-'));

const stub = (name, body) => {
    const path = join(stubDir, name);
    writeFileSync(path, body);
    return pathToFileURL(path).href;
};

const glibUrl = stub('glib.js', `
export default {
    PRIORITY_DEFAULT: 0,
    SOURCE_CONTINUE: true,
    SOURCE_REMOVE: false,
    timeout_add(priority, ms, callback) {
        return globalThis.__glassify.timeoutAdd(ms, callback);
    },
    source_remove(id) {
        globalThis.__glassify.sourceRemove(id);
    },
};
`);

const metaUrl = stub('meta.js', `
export default {WindowType: {NORMAL: 0, DIALOG: 2, MODAL_DIALOG: 3}};
`);

const mainUrl = stub('main.js', `
const harness = () => globalThis.__glassify;
export let panel = null;
export let overview = null;
export function __bind() {
    panel = harness().panel;
    overview = harness().overview;
}
`);

const extensionBaseUrl = stub('extensionBase.js', `
export class Extension {
    getSettings() {
        return globalThis.__glassify.settings;
    }
}
`);

const source = readFileSync(join(repoDir, 'extension.js'), 'utf8');
const libUrl = pathToFileURL(join(repoDir, 'lib.js')).href;
const transformed = source
    .replace("'gi://GLib'", JSON.stringify(glibUrl))
    .replace("'gi://Meta'", JSON.stringify(metaUrl))
    .replace("'resource:///org/gnome/shell/ui/main.js'", JSON.stringify(mainUrl))
    .replace("'resource:///org/gnome/shell/extensions/extension.js'", JSON.stringify(extensionBaseUrl))
    .replace("'./lib.js'", JSON.stringify(libUrl));

const extensionPath = join(stubDir, 'extension-under-test.mjs');
writeFileSync(extensionPath, transformed);

const extensionModule = await import(pathToFileURL(extensionPath).href);
const MainStub = await import(mainUrl);

function makeSignals() {
    const handlers = new Map();
    let nextId = 1;
    return {
        handlers,
        connect(name, callback) {
            const id = nextId++;
            handlers.set(id, {name, callback});
            return id;
        },
        disconnect(id) {
            handlers.delete(id);
        },
        emit(name, ...args) {
            for (const {name: handlerName, callback} of [...handlers.values()]) {
                if (handlerName === name)
                    callback(this, ...args);
            }
        },
        countFor(name) {
            return [...handlers.values()].filter(h => h.name === name).length;
        },
    };
}

function makeActor({type = 0, opacity = 255, transition = null} = {}) {
    return {
        opacity,
        meta_window: {get_window_type: () => type},
        get_transition: name => (name === 'opacity' ? transition : null),
    };
}

function harness({settingsValues = {'window-transparency': 20, 'panel-transparency': 50}, withSettings = true} = {}) {
    const timers = new Map();
    let nextTimerId = 1;

    const display = makeSignals();
    const overview = makeSignals();
    const settingsSignals = makeSignals();
    const values = {...settingsValues};

    const settings = {
        get_int: key => values[key],
        connect(name, callback) {
            return settingsSignals.connect(name, callback);
        },
        disconnect(id) {
            settingsSignals.disconnect(id);
        },
        set(key, value) {
            values[key] = value;
            settingsSignals.emit(`changed::${key}`);
        },
    };

    const state = {
        values,
        settings: withSettings ? settings : null,
        settingsSignals,
        panel: {style: 'theme-default', set_style(style) {
            this.style = style;
        }},
        overview,
        actors: [makeActor({type: 0}), makeActor({type: 2}), makeActor({type: 0, opacity: 128})],
        timeoutAdd(ms, callback) {
            const id = nextTimerId++;
            timers.set(id, {ms, callback});
            return id;
        },
        sourceRemove(id) {
            timers.delete(id);
        },
        timers,
        display,
        fireTimers(ms = null) {
            for (const [id, timer] of [...timers.entries()]) {
                if (ms !== null && timer.ms !== ms)
                    continue;
                timers.delete(id);
                // GLib keeps a source alive when its callback returns SOURCE_CONTINUE.
                if (timer.callback() === true)
                    timers.set(id, timer);
            }
        },
    };

    globalThis.__glassify = state;
    Object.defineProperty(globalThis, 'global', {
        configurable: true,
        writable: true,
        value: {
            display,
            get_window_actors: () => state.actors,
        },
    });

    MainStub.__bind();
    return state;
}

const freshExtension = () => new extensionModule.default();

test('enable() applies the top bar style and the window opacity', () => {
    const state = harness();
    const ext = freshExtension();
    ext.enable();

    assert.equal(state.panel.style, 'background-color: rgba(0, 0, 0, 0.500);');
    assert.equal(state.actors[0].opacity, 204);
    assert.equal(state.actors[1].opacity, 255, 'dialogs are left alone');
    assert.equal(state.actors[2].opacity, 204);

    ext.disable();
});

test('changing a setting updates that surface immediately', () => {
    const state = harness();
    const ext = freshExtension();
    ext.enable();

    state.settings.set('window-transparency', 60);
    assert.equal(state.actors[0].opacity, 102);

    state.settings.set('panel-transparency', 100);
    assert.equal(state.panel.style, 'background-color: rgba(0, 0, 0, 0.000);');

    state.settings.set('panel-transparency', 0);
    assert.equal(state.panel.style, null, '0% hands the panel back to the theme');

    ext.disable();
});

test('the periodic resync puts transparency back after the shell resets it', () => {
    const state = harness();
    const ext = freshExtension();
    ext.enable();

    state.actors[0].opacity = 255; // shell finished its map animation
    state.fireTimers(800);
    assert.equal(state.actors[0].opacity, 204);

    ext.disable();
});

test('a new window gets its transparency after the map animation', () => {
    const state = harness();
    const ext = freshExtension();
    ext.enable();

    const fresh = makeActor({opacity: 255});
    state.actors.push(fresh);
    state.display.emit('window-created');
    state.fireTimers(450);

    assert.equal(fresh.opacity, 204);

    ext.disable();
});

test('windows that are mid-animation are not touched, but are caught later', () => {
    const state = harness();
    const ext = freshExtension();
    ext.enable();

    const animating = makeActor({opacity: 0, transition: {}});
    state.actors.push(animating);
    state.fireTimers(800);
    assert.equal(animating.opacity, 0, 'animation left alone');

    animating.get_transition = () => null; // animation over
    state.fireTimers(800);
    assert.equal(animating.opacity, 204);

    ext.disable();
});

test('disable() restores windows, clears the panel, and disconnects everything', () => {
    const state = harness();
    const ext = freshExtension();
    ext.enable();

    ext.disable();

    assert.equal(state.actors[0].opacity, 255);
    assert.equal(state.actors[2].opacity, 255);
    assert.equal(state.panel.style, null);
    assert.equal(state.timers.size, 0, 'no timers left behind');
    assert.equal(state.display.handlers.size, 0, 'display signals disconnected');
    assert.equal(state.overview.handlers.size, 0, 'overview signals disconnected');
    assert.equal(state.settingsSignals.handlers.size, 0, 'settings signals disconnected');
});

test('without a compiled schema the extension still runs on its defaults', () => {
    const state = harness({withSettings: false});
    const ext = freshExtension();
    ext.enable();

    assert.equal(state.actors[0].opacity, 204);
    assert.equal(state.panel.style, 'background-color: rgba(0, 0, 0, 0.500);');

    ext.disable();
    assert.equal(state.actors[0].opacity, 255);
});
