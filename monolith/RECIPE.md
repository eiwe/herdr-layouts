# Monolith

A full-window layout for the Herdr desktop app built like a piece of
industrial hardware: a light concrete-grey frame, black terminal cards set
into it, heavy black section rules, and segmented keys. Spline Sans Mono at
10 to 11 px. Each agent's state is a tiny three-bar meter, 8 by 9 px, in
signal blue, safety orange or a deep green. Terminals keep the person's own
font, size and colors.

![Monolith](preview.png)

## What you see

- **Frame:** background `#d3d6ce`; the work area behind the cards is a
  darker `#c7cbc1`. No system title bar; the macOS window buttons sit at
  `[14, 12]` in the sidebar's top strip. Dividers are 1 px `#a9ada3`, blue
  `#1f3dff` on hover. Text `#111310`, muted `#4a4f46`, dim `#8d9288`.
- **Meters** (every list, tab and pane header): three 2 px bars, 1 px apart,
  standing on a common baseline in an 8 × 9 px box.
  - working: blue `#1f3dff`, the bars rise and fall at 600, 800 and 1000 ms
  - blocked: orange `#ff3d00`, three full bars that blink
  - done: green `#00806a`, a falling staircase (9, 6, 3 px)
  - idle: grey `#8d9288`, three 3 px stubs
- **Sidebar** (208 px, left):
  - Top strip, 38 px: room for the window buttons, `«` to fold the sidebar,
    and a 9 px registration cross in `#a9ada3` in the corner.
  - Spaces: a 3 px black rule, then **spaces** in bold, `/11` muted, and `+`.
    Each machine is a muted header: its name, `online` or its state in
    `#a32a00`, and `+` for a new space. Spaces are 20 px rows with 3 px
    corners: meter, name, git ahead/behind and changes, and the space's
    number. The shown space is a black key with light text and a bold name;
    its working meter turns a lighter blue `#8fa0ff`.
  - Agents: the same 3 px rule, **agents** `/12`, and a sort button. Groups
    under a meter and a bold label with its count (`done 3`), the label in
    the state's darker text shade (blocked `#a32a00`, done `#005f4e`). Each
    agent is a 19 px row: meter, name, a muted tail with its detail, its
    age. The focused agent's row is `#c4c8bf` with a bold name.
  - Footer, 40 px: a black `settings` key and an outlined `+ machine` key.
- **Tab bar** (36 px, top of the work area): each tab is a 24 px key with
  meter, number and name. The shown tab is black with light text and a `×`.
  `+` follows the last tab. On the right: `space / machine` in muted, then
  outlined `files` and `changes` keys (black while their panel is open), and
  window buttons where the system draws none.
- **Panes:** black terminal cards, radius 4, 2 px border `#a9ada3`, 2 px
  blue `#1f3dff` when focused. A 24 px header strip on top, `#d3d6ce` when
  focused and `#c7cbc1` otherwise: meter, the name (bold when focused), the
  folder in muted, the status word, and icon keys split right, split down,
  zoom (unzoom when zoomed) and close. The icons hide when the pane is
  420 px wide or less.
- **Side panel:** Herdr's Files and Changes, 360 px, hidden until opened,
  radius 4, 2 px border `#a9ada3`.
- **Status strip** (24 px, bottom, a 1 px rule above): bold `herdr-core`,
  `machine · branch`, the space and agent counts, the working, blocked and
  done counts in bold and their state's color (only when not zero, blocked
  blinks), then the time `HH:MM` and the palette key from `keys.json`,
  shown as `⌘⇧P commands`.

## How it behaves

- **Working:** each bar's height loops on its own period, so the meter
  never repeats in step.
- **Blocked:** the meter and the status-strip count blink (opacity 0.3 to 1,
  900 ms).
- **Done** and **idle** are still.
- Spaces: click selects, drag reorders, right-click opens the menu, a
  machine header folds its spaces, `+` opens a new space.
- Agents: click focuses the agent's pane; hover shows the pin; the sort
  button opens a popup: Priority (grouped by state, most urgent first) or
  Grouped by space.
- Tabs: click selects, drag reorders, double-click renames, right-click
  opens the tab menu, `×` closes the shown tab, scrolling over the bar
  switches. The open side panel is remembered per space.
- `«` folds the sidebar to a 76 px rail (44 px off macOS) with each space's
  number and meter; `»` in the footer unfolds it to its last width.
- Clicking the palette key opens the command palette.
- All motion is native (`.loop("height")` for the bars, `.loop("opacity")`
  for the blink). The clock checks every 10 s.

## Built from

- `layouts/monolith.json`: the same tree as Braille's with these values:
  root `row` with `titlebar: none`, `traffic_lights` `[14, 12]`,
  `background` `#d3d6ce`, `ui_font` Spline Sans Mono, `terminal_padding`
  `[10, 8]`. Children:
  - `sidebar` column, 208 px (min 76, max 420, `resizable: false`,
    background `#d3d6ce`): `sidebar-top` (38 px, `window_drag`), `spaces`
    and `agents` (weight 1, min 80 each), `sidebar-footer` (40 px).
  - `work` column: `tabs` (36 px, `window_drag`), `work-body` row
    (background `#c7cbc1`, gap 8, padding 8) with the `main` block
    (`tab: active`, pane frame radius 4 with a 24 px `monolith-pane`
    header, `lone: true`) and the hidden `panel` column holding the
    `panel-body` stack of the shipped `files` and `changes` mods, then
    `status` (24 px).
- `colors` keep Herdr's own panels dark: chrome, surface and popover
  `#1a1c18`, canvas `#c7cbc1`, accent and working `#7b8cff`, blocked
  `#ff5a1f`, done `#2fc2a2`, idle `#8d9288`. The light frame is drawn by the
  layout's backgrounds and the mods, not by the theme.
- `mods/monolith-frame`: new; parts `top` and `footer`. Carries Spline Sans
  Mono Regular, Medium, SemiBold and Bold (SIL OFL 1.1) in `fonts/`.
- `mods/monolith-spaces` (from `spaces`), `monolith-agents` (from
  `agents`), `monolith-tabs` (from `tabs`, with `win-*.svg`),
  `monolith-pane` (from `pane`, with `split-right`, `split-down`, `zoom`,
  `unzoom`, `close` svgs), `monolith-status` (from `workspace-status`), each
  by way of the Braille and Bunker copies.
- Shipped mods used: `files` and `changes` in the side panel; `monolith-agents` draws
  the sort, check and pin icons from `mods/workspace-chrome/*.svg`.
- Commands: as Braille, plus `tab.close`.
- Programs: `monolith-spaces` runs `git status` in each space's folder and
  `hc machine ls` to list machines (as Herdr's own `spaces` mod does).

## Watch out

- Don't set `colors.foreground` or `colors.background` to the light frame
  colors: the theme's colors also apply to the terminals, so the terminal
  text and Herdr's Settings, palette and dialogs would turn light too. Keep
  the theme dark and paint the frame with node backgrounds and mod colors.
- Leave `font` out of the layout. The terminals then use the `font` in
  `settings.json`; it should be a Nerd Font, so prompt and tool glyphs
  render.
- A meter needs `items_end` on its row and `flex_none` on each bar, or the
  bars stretch to the row's height.
- Keep the registration cross in the rule grey; in black, next to `«`, it
  reads as a second `+` button.
- `+ machine` needs `whitespace_nowrap`, or it wraps at 208 px.
- Agent ages start from install (the mod's own `localStorage`), so every
  agent shows `<1m` at first.

## Done when

- `herdr-app check` passes for every `mods/monolith-*` folder.
- After `layout.switch {"name":"monolith"}`, `herdr-app status` shows no
  errors.
- The sidebar and bars are in Spline Sans Mono; the terminal text is in the
  Nerd Font from `settings.json`.
- A working agent's meter moves in the sidebar, its tab and its pane
  header; a blocked one blinks orange; a done one shows the green
  staircase.
- Settings and the command palette open dark, not light grey.
- `«` folds the sidebar to the rail and `»` brings it back at its old width.
