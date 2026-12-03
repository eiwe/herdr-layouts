# herdr-layouts

Layouts for the [Herdr](https://herdr.dev) desktop app. In Herdr a **layout**
is the whole window and its look: `layouts/<name>.json` plus the **mods**
(panels written in JavaScript) it uses. A Herdr **theme** is narrower: only the
terminal and panel colors (`themes/<name>.json`).

Each folder here is one layout, laid out the way Herdr's gallery expects
(`layouts/`, `mods/`, `RECIPE.md`), so it can be installed on its own.

Built with [Claude Code](https://claude.com/claude-code) as co-developer:
mockups, layouts and mods were designed and written together.

## Layouts

| Folder | Inspired by | What it is | State |
|---|---|---|---|
| [`braille/`](braille/RECIPE.md) | Terminal multiplexers such as tmux | Black terminal, one teal accent, box-drawing rules and a braille spinner; a 188 px sidebar | Built |
| [`bridge/`](bridge/RECIPE.md) | LCARS, the console style from Star Trek | Starship console: colored elbows, rails and pill buttons | Built |
| [`bunker/`](bunker/RECIPE.md) | The terminal screens in the TV series Silo | Bunker terminal: grey-green housing, green phosphor screens, DOS menus | Built |
| [`monolith/`](monolith/RECIPE.md) | Industrial hardware and its control panels | Concrete-grey frame, black terminal cards, heavy section rules and three-bar state meters | Built |
| [`romulus/`](romulus/RECIPE.md) | The ship consoles in the film Alien: Romulus | Ship console: amber screens, orange command keys, boxed digits, a wake-up sequence | Built |

### Braille

![Braille layout: a narrow black sidebar lists spaces on tree lines and agents with one-character status marks, beside a terminal pane with a tmux-style tab bar and status line](braille/preview.png)

### Bridge

![Bridge layout: orange, lilac and gold rails frame the spaces and agents sidebar beside two terminal panes](bridge/preview.png)

### Bunker

![Bunker layout: a grey-green housing holds green phosphor panels for spaces, the agent log and two terminal panes, with an alert banner on top](bunker/preview.png)

### Monolith

![Monolith layout: a light grey frame with bold black section rules holds the spaces and agents lists, segmented tab keys and a black terminal card with a blue focus border](monolith/preview.png)

### Romulus

![Romulus layout: a dark housing holds amber panels for spaces and active operations, a column of orange keys, and a red attention banner over two terminal panes](romulus/preview.png)

## Install

```sh
./install.sh bridge
herdr-app do layout.switch '{"name":"bridge"}'
```

`install.sh <layout>` copies that folder's `layouts/` and `mods/` into
`~/.config/herdr-app` (or `$HERDR_APP_HOME`) and runs `herdr-app check` on
each mod. Run it with no argument to list the layouts. Switch back to Herdr's
own layout with Cmd-Shift-L, or `layout.switch {"name":"main"}`.

## Adding a layout

1. Make `<name>/layouts/<name>.json` and `<name>/mods/<name>-*/`. Prefix
   mod names with the layout name so layouts never share or overwrite a mod.
2. Write `<name>/RECIPE.md` (Herdr's format: what you see, how it behaves,
   built from, watch out, done when).
3. Save a screenshot of the layout as `<name>/preview.png` (`herdr-app shot`).
   The gallery lists a folder once it has `layouts/`, `mods/`, `RECIPE.md`
   and `preview.png`.
4. Add a row to the table above, and the screenshot under it.

## Terminal look

The layouts leave the terminal font, size and theme to `settings.json`.
The look they were designed with:

```json
{
  "theme": "graphite",
  "colors": { "background": "#000000" },
  "font": "Hack Nerd Font Mono",
  "font_size": 13
}
```

## Licences

- Mods named `<layout>-tabs` (or `-header`), `-spaces`, `-agents`, `-pane`
  and `-status`
  are modified copies of mods shipped with the Herdr app (version 0.1.13),
  which is open source under the Apache License 2.0.
- Antonio (`bridge/mods/bridge-frame/fonts/`) and VT323
  (`bunker/mods/bunker-frame/fonts/`) are licensed under the SIL Open Font
  License 1.1; see the `OFL.txt` beside each.
- Barlow Semi Condensed (`bridge/mods/bridge-frame/fonts/`) is licensed under
  the SIL Open Font License 1.1; see `OFL-Barlow.txt` beside it.
- IBM Plex Mono (`braille/mods/braille-frame/fonts/`) and Spline Sans Mono
  (`monolith/mods/monolith-frame/fonts/`) are licensed under the SIL Open Font
  License 1.1; see the `OFL-*.txt` beside them.
- Share Tech Mono and Barlow Semi Condensed (`romulus/mods/romulus-frame/fonts/`)
  are licensed under the SIL Open Font License 1.1; see the `OFL-*.txt` beside them.
- The bridge look is inspired by LCARS, the console style from Star Trek; the bunker look is inspired
  by the screens in the TV series Silo; the romulus look by the ship consoles in the film
  Alien: Romulus. These are unofficial fan-styled layouts with no affiliation. Bridge and
  Bunker use original artwork; Romulus carries the film's fictional company logo
  (`romulus/mods/romulus-frame/mark*.svg`), redrawn as vector paths. The mark is a studio
  trademark and belongs to its owner.
