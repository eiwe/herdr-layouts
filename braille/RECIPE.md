# Braille

A full-window layout for the Herdr desktop app that reads like a
well-configured terminal multiplexer: pure black, one teal accent, IBM Plex
Mono at 10 to 11 px, and text-drawn decoration (box-drawing rules, tree lines,
a braille spinner). The sidebar is 188 px and every status mark is one 9 px
character, so names get the width. Terminals keep the person's own font, size
and colors.

![Braille](preview.png)

## What you see

- **Window:** background `#000000`, no system title bar; the macOS window
  buttons sit at `[14, 12]` in the sidebar's top strip. Dividers are 1 px
  `#262c30`, teal `#2ee6c5` on hover. Text `#dae0e3`, muted `#8a9499`, dim
  `#5a6368`, rules `#394147`. States: working teal `#2ee6c5`, blocked pink
  `#ff4775`, done amber `#ffb547`, idle `#5a6368`.
- **Status marks** (every list, tab and pane header): one 9 px cell. Working
  is a braille spinner `⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏`, blocked is a bold `!` that blinks,
  done is a check, idle is `·`, no agent is blank.
- **Sidebar** (188 px, left):
  - Top strip, 36 px: room for the window buttons, `«` on the right to fold
    the sidebar.
  - Spaces: a rule head `── spaces ─── 11 +`. Each machine is a header line:
    `▾`/`▸` to fold, its name, `up` or its state, and `+` for a new space.
    Spaces are 18 px rows: a tree character (`├`, `└` on the last, `│ └` for
    a worktree), the mark, the name, the git branch when it isn't main or
    master, git ahead/behind and changes, and the space's number. The name
    takes the row's width and is cut only when the row is full; the branch
    is cut first. The shown space has a teal name inside a 1 px teal
    outline, like the focused pane's border.
  - Agents: a rule head `── agents ─── 12` with a sort button. Agents group
    under lowercase headers in their state's color, `blocked (1)`, `done (3)`,
    `working (2)`, `idle (7)`. Each agent is one 18 px row: mark, name (up
    to 96 px), a 10 px muted tail with its detail and `@machine`, its age,
    and a pin on hover. The focused agent gets the same teal outline.
    Helper agents hang under their parent on text tree lines.
  - Footer, 26 px: `:settings` and `:add-machine`, the colons in teal.
- **Tab bar** (28 px, top of the work area), tmux style: `[dev]` in teal,
  then each tab as mark plus `1:claude-code*`. The shown tab is black text
  on teal; the others end in `-`. `+new` follows the last tab. On the right:
  the machine name, `f files` and `c changes` (the key letter in teal, lit
  while that panel is open), and window buttons where the system draws none.
- **Panes:** 8 px apart and 8 px from the edges, square corners, 1 px border
  `#394147`, teal when focused. A 20 px header that reads as the pane's top
  border: the name (teal when focused), the folder in muted, a 1 px rule that
  fills the row, then mark, status word in its state's color, a short rule,
  and the controls `│ ─ z x` (split right, split down, zoom, close). The
  controls hide when the pane is 420 px wide or less.
- **Side panel:** Herdr's Files and Changes, 360 px, hidden until opened,
  1 px border `#394147`.
- **Status line** (22 px, bottom): a teal block with black `herdr-core`,
  `machine:branch`, `│`, the space count; on the right the working, blocked
  and done counts (only when not zero, blocked blinks), the agent count, the
  time and date `HH:MM YYYY-MM-DD`, and the palette key from `keys.json`.

## How it behaves

- **Working:** the braille spinner turns at 80 ms a frame in teal, in the
  sidebar, the tab and the pane header.
- **Blocked:** a pink `!` that blinks (opacity 0.3 to 1, 900 ms), and a
  blinking count in the status line. In the sidebar, every blocked space and
  agent gets the outline, and it pulses from teal to red `#ff4775` and back
  every 1.2 s, whether or not the row is selected.
- **Done:** an amber check; **idle:** a dim `·`.
- Spaces: click selects, drag reorders, right-click opens the menu, `▾`
  folds a machine, `+` opens a new space on that machine.
- Agents: click focuses the agent's pane; hover shows the pin; the sort
  button opens a popup: Priority (grouped by state, most urgent first) or
  Grouped by space.
- Tabs: click selects, drag reorders, double-click renames, right-click
  opens the tab menu, scrolling over the bar switches. The open side panel
  is remembered per space.
- `«` folds the sidebar to a 76 px rail (44 px off macOS) that shows each
  space's number and mark; `»` in the footer unfolds it to its last width.
- Clicking the palette key opens the command palette.
- All motion is native (`.frames()` for the spinner, `.loop("opacity")` for
  the blink). The clock checks every 10 s and redraws when the minute
  changes.

## Built from

- `layouts/braille.json`: root `row` with `titlebar: none`,
  `traffic_lights` `[14, 12]`, `ui_font` IBM Plex Mono, `terminal_padding`
  `[10, 8]` and `colors` for every panel role. Children:
  - `sidebar` column, 188 px (min 76, max 420, `resizable: false`):
    `sidebar-top` (36 px, `window_drag`), `spaces` and `agents` (weight 1,
    min 80 each), `sidebar-footer` (26 px).
  - `work` column: `tabs` (28 px, `window_drag`), `work-body` row (gap 8,
    padding 8) with the `main` block (`tab: active`, pane frame with a 20 px
    `braille-pane` header, `lone: true`) and the hidden `panel` column
    holding the `panel-body` stack of the shipped `files` and `changes`
    mods, then `status` (22 px).
- `mods/braille-frame`: new; parts `top` and `footer`. Carries IBM Plex Mono
  Regular, Medium and SemiBold (SIL OFL 1.1) in `fonts/`.
- `mods/braille-spaces` (from `spaces`), `braille-agents` (from `agents`),
  `braille-tabs` (from `tabs`), `braille-pane` (from `pane`),
  `braille-status` (from `workspace-status`), each by way of the Bunker
  copies. Their data and behavior are Herdr's; the drawing is new.
- Shipped mods used: `files` and `changes` in the side panel; `braille-agents` draws
  the sort, check and pin icons from `mods/workspace-chrome/*.svg`.
- Commands: `space.select`, `space.new`, `space.move`, `tab.select`,
  `tab.move`, `tab.rename`, `pane.focus`, `pane.split`, `pane.zoom`,
  `pane.close`, `terminal.peek`, `terminal.pin`, `layout.resize`,
  `layout.show`, `layout.hide`, `layout.select`, `app.settings`,
  `app.palette`, `mod.open`, `window.*`.
- Programs: `braille-spaces` runs `git status` in each space's folder for
  the ahead/behind and changes, and `hc machine ls` to list machines (as
  Herdr's own `spaces` mod does).

## Watch out

- Leave `font` out of the layout. The terminals then use the `font` in
  `settings.json`; it should be a Nerd Font, so prompt and tool glyphs
  render.
- IBM Plex Mono has no `✓`, and the fallback glyph reads like a `V`. The done
  mark uses the Nerd Font check (`nf-fa-check`, U+F00C) from the first font
  in `fonts()` whose name ends in `Nerd Font Mono`, and falls back to `✓`
  when there is none.
- `resizable` is valid on columns and rows, not on blocks; the sidebar is a
  fixed column, and folding it uses `layout.resize`.
- Put `+new` inside the scrolling tab row, not after it, or it ends up at
  the far right of the bar.
- Draw the row outline as an absolute overlay (`left/top/right/bottom(0)`,
  1 px border), not as the row's own border. An absolute child's offsets
  count from inside the parent's border, and negative offsets are ignored,
  so a red ring over a bordered row lands 1 px inside it. Rows are inset
  4 px (`mx(4)`, `px(4)`) so the outline doesn't touch the sidebar's edges.
- Loops animate opacity, width, height, left and top, not color. The
  teal-to-red pulse is a red ring over the teal one, its opacity looping
  0 to 1.
- Agent ages start from install: they are tracked in the mod's own
  `localStorage`, so every agent shows `<1m` at first.
- Herdr's own screens (Settings, palette, dialogs) keep their shape and take
  only the colors.

## Done when

- `herdr-app check` passes for every `mods/braille-*` folder.
- After `layout.switch {"name":"braille"}`, `herdr-app status` shows no
  errors.
- The terminal text is in the Nerd Font from `settings.json`, not Plex Mono.
- A working agent spins in the sidebar, its tab and its pane header; a
  blocked one shows a blinking pink `!` and its sidebar rows' outlines pulse
  teal to red; a done one shows an amber check.
- `«` folds the sidebar to the rail and `»` brings it back at its old width.
