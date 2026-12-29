// Tests for the pure logic in lib.js. Run with: node --test test-lib.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    clampPercent,
    opacityFromPercent,
    panelStyleFor,
    applyWindowOpacity,
    restoreWindowOpacity,
    FULL_OPACITY,
} from './lib.js';

function fakeActor({type = 0, opacity = FULL_OPACITY, transition = null, window = {type}} = {}) {
    const actor = {
        opacity,
        meta_window: window,
        get_transition: name => (name === 'opacity' ? transition : null),
    };
    return actor;
}

test('clampPercent keeps values inside 0..100 as whole numbers', () => {
    assert.equal(clampPercent(-5), 0);
    assert.equal(clampPercent(0), 0);
    assert.equal(clampPercent(33.6), 34);
    assert.equal(clampPercent(100), 100);
    assert.equal(clampPercent(150), 100);
    assert.equal(clampPercent(Number.NaN), 0);
    assert.equal(clampPercent('50'), 0);
    assert.equal(clampPercent(null), 0);
});

test('opacityFromPercent maps 0..100 transparency onto 255..0 opacity', () => {
    assert.equal(opacityFromPercent(0), 255);
    assert.equal(opacityFromPercent(20), 204);
    assert.equal(opacityFromPercent(50), 128);
    assert.equal(opacityFromPercent(100), 0);
    assert.equal(opacityFromPercent(-10), 255);
    assert.equal(opacityFromPercent(120), 0);
});

test('opacityFromPercent always yields an integer in range', () => {
    for (let percent = 0; percent <= 100; percent++) {
        const opacity = opacityFromPercent(percent);
        assert.ok(Number.isInteger(opacity), `${percent} -> ${opacity} is not an integer`);
        assert.ok(opacity >= 0 && opacity <= 255, `${percent} -> ${opacity} out of range`);
    }
});

test('panelStyleFor leaves the theme alone at 0%', () => {
    assert.equal(panelStyleFor(0), null);
    assert.equal(panelStyleFor(-20), null);
});

test('panelStyleFor turns transparency into an rgba background', () => {
    assert.equal(panelStyleFor(100), 'background-color: rgba(0, 0, 0, 0.000);');
    assert.equal(panelStyleFor(40), 'background-color: rgba(0, 0, 0, 0.600);');
    assert.equal(panelStyleFor(25), 'background-color: rgba(0, 0, 0, 0.750);');
    assert.equal(panelStyleFor(150), 'background-color: rgba(0, 0, 0, 0.000);');
});

test('applyWindowOpacity only touches target windows', () => {
    const normal = fakeActor({type: 0});
    const dialog = fakeActor({type: 2});
    const isNormal = window => window.type === 0;

    const changed = applyWindowOpacity([normal, dialog], 20, isNormal);

    assert.equal(changed, 1);
    assert.equal(normal.opacity, 204);
    assert.equal(dialog.opacity, 255);
});

test('applyWindowOpacity skips actors that are mid-animation', () => {
    const animating = fakeActor({opacity: 255, transition: {}});
    const settled = fakeActor({opacity: 255});

    const changed = applyWindowOpacity([animating, settled], 50);

    assert.equal(changed, 1);
    assert.equal(animating.opacity, 255);
    assert.equal(settled.opacity, 128);
});

test('applyWindowOpacity is idempotent and survives junk entries', () => {
    const actor = fakeActor({opacity: 204});
    const noWindow = {opacity: 255, meta_window: null, get_transition: () => null};

    assert.equal(applyWindowOpacity([actor], 20), 0);
    assert.equal(applyWindowOpacity([actor, null, undefined, noWindow], 20), 0);
    assert.equal(actor.opacity, 204);
});

test('applyWindowOpacity re-applies after the shell resets opacity on map', () => {
    const actor = fakeActor({opacity: 255}); // shell finished its open animation
    applyWindowOpacity([actor], 30);
    assert.equal(actor.opacity, 179);

    actor.opacity = 255; // shell reset it again
    applyWindowOpacity([actor], 30);
    assert.equal(actor.opacity, 179);
});

test('applyWindowOpacity with 0% makes windows solid again', () => {
    const actor = fakeActor({opacity: 128});
    applyWindowOpacity([actor], 0);
    assert.equal(actor.opacity, 255);
});

test('restoreWindowOpacity puts everything back to opaque', () => {
    const first = fakeActor({opacity: 100});
    const second = fakeActor({opacity: 255});

    const changed = restoreWindowOpacity([first, second, null]);

    assert.equal(changed, 1);
    assert.equal(first.opacity, 255);
    assert.equal(second.opacity, 255);
});
