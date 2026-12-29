// Pure helpers for Glassify, kept free of GNOME imports so they can be tested
// outside the shell.

export const MIN_PERCENT = 0;
export const MAX_PERCENT = 100;
export const FULL_OPACITY = 255;

/** Clamp a transparency percentage to a whole number between 0 and 100. */
export function clampPercent(value) {
    if (typeof value !== 'number' || !Number.isFinite(value))
        return MIN_PERCENT;

    const rounded = Math.round(value);
    if (rounded < MIN_PERCENT)
        return MIN_PERCENT;
    if (rounded > MAX_PERCENT)
        return MAX_PERCENT;
    return rounded;
}

/**
 * Turn a transparency percentage into a Clutter opacity.
 * 0% transparent means fully opaque (255), 100% means invisible (0).
 */
export function opacityFromPercent(percent) {
    const clamped = clampPercent(percent);
    return Math.round(FULL_OPACITY * (1 - clamped / 100));
}

/**
 * Inline style for the top bar. At 0% we return null so the theme's own
 * background comes back untouched.
 */
export function panelStyleFor(percent) {
    const clamped = clampPercent(percent);
    if (clamped === 0)
        return null;

    const alpha = (100 - clamped) / 100;
    return `background-color: rgba(0, 0, 0, ${alpha.toFixed(3)});`;
}

/**
 * Set the opacity of every target window actor.
 *
 * `isTarget` gets the Meta.Window and decides whether it is in scope.
 * Actors with an opacity transition running are left alone: the shell is
 * animating them (opening, closing, overview) and overriding mid-animation
 * makes windows jump. The periodic resync catches them once they settle.
 *
 * Returns how many actors were changed.
 */
export function applyWindowOpacity(actors, percent, isTarget = null) {
    const opacity = opacityFromPercent(percent);
    let changed = 0;

    for (const actor of actors) {
        if (!actor)
            continue;

        const window = actor.meta_window;
        if (!window)
            continue;

        if (isTarget && !isTarget(window))
            continue;

        if (typeof actor.get_transition === 'function' &&
            actor.get_transition('opacity') !== null)
            continue;

        if (actor.opacity !== opacity) {
            actor.opacity = opacity;
            changed++;
        }
    }

    return changed;
}

/** Put every window back to fully opaque. */
export function restoreWindowOpacity(actors) {
    let changed = 0;

    for (const actor of actors) {
        if (!actor)
            continue;

        if (actor.opacity !== FULL_OPACITY) {
            actor.opacity = FULL_OPACITY;
            changed++;
        }
    }

    return changed;
}
