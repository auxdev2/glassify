# Glassify

Transparent windows and a transparent top bar for GNOME Shell, with a slider for each one.

Most "transparent panel" extensions stop at the panel. This one does both surfaces, from one switch, with no blur, no daemon and no dependencies.

## What it does

- **Windows.** Every normal application window is drawn at the opacity you pick. 0% is solid, 100% is invisible, the default is 20%.
- **Top bar.** The panel background becomes `rgba(0, 0, 0, alpha)` at the transparency you pick. 0% hands the bar back to your theme untouched, the default is 50%.
- Both sliders live in the extension preferences, so changes apply as you drag them.

## Requirements

- GNOME Shell 45 or newer (ESM extensions). The manifest lists 45 to 51; it is written against the API as it stands in GNOME Shell 51, which is what Arch ships.
- Nothing else. No gjs add-ons, no daemon, no build step.

## Install

### Option 1: the packaged zip

```sh
gnome-extensions install glassify@auxdev2.github.io.shell-extension.zip
gnome-extensions enable glassify@auxdev2.github.io
```

Then restart the shell: `Alt+F2`, `r`, Enter on X11; log out and back in on Wayland.

### Option 2: from this checkout

```sh
git clone https://github.com/auxdev2/glassify
cd glassify
./install.sh
```

`install.sh` copies the extension into `~/.local/share/gnome-shell/extensions/`, compiles the settings schema, and prints the restart steps. It needs `glib-compile-schemas` (`sudo pacman -S glib2` on Arch).

If you copy the files into the extensions folder by hand, do not forget the schema:

```sh
glib-compile-schemas ~/.local/share/gnome-shell/extensions/glassify@auxdev2.github.io/schemas
```

The extension still loads without it (it falls back to 20% windows and 50% top bar), but the preferences window needs the compiled schema.

## Use

```sh
gnome-extensions prefs glassify@auxdev2.github.io
```

or open **Extensions** and click the gear next to Glassify. Two spin rows: **Windows** and **Top bar**, 0 to 100 in steps of 5. Dragging applies live.

Settings are stored in GSettings under `org.gnome.shell.extensions.glassify`:

```sh
gsettings --schemadir ~/.local/share/gnome-shell/extensions/glassify@auxdev2.github.io/schemas \
  get org.gnome.shell.extensions.glassify window-transparency
```

## How it works

- Windows: `global.get_window_actors()` gives one actor per window; the extension sets `actor.opacity` on the ones whose `Meta.WindowType` is `NORMAL`. Dialogs and popups are left alone.
- Top bar: `Main.panel.set_style()` with an `rgba()` background. At 0% the inline style is cleared so the theme's own `#panel` rule comes back.
- GNOME Shell resets a window's opacity itself when a window finishes its open animation, when the overview hides, and when a window is unminimized. So the extension re-applies on `window-created`, on `restacked`, when the overview hides, and on an 800 ms timer. Actors that are mid-transition are skipped so the shell's animations are not cut short, and the next tick catches them.

## Notes and limits

- A fully transparent window still takes clicks; you just cannot see it.
- Video players and fullscreen apps get the same treatment. If that bothers you, set windows to 0% when you watch something.
- With a bright wallpaper the top bar text can get hard to read at high transparency.
- Transparency is per window actor, so the window shadow fades with it.

## Uninstall

```sh
gnome-extensions disable glassify@auxdev2.github.io
rm -rf ~/.local/share/gnome-shell/extensions/glassify@auxdev2.github.io
```

## Development

`lib.js` holds the logic with no GNOME imports, and `extension.js` is thin glue over it. Both have tests that run outside the shell:

```sh
node --test test-lib.mjs test-extension.mjs
```

`test-extension.mjs` runs the real `extension.js` against a fake shell: fake `GLib`, `Meta`, `Main.panel`, display signals and window actors. It checks that enable applies both surfaces, that settings changes land immediately, that a window reset by the shell is fixed on the next tick, that mid-animation actors are skipped, that disable restores everything and leaves no timers or handlers behind, and that the extension still works when the schema was never compiled.

## License

MIT.
