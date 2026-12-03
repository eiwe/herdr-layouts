// Braille tab bar for the `braille` layout, built from Herdr's `tabs` mod via bunker-header.
// One 28 px line in the style of a tmux status line:
//   [dev] ⠹1:claude-code*  ·2:zsh-  +new                     this-computer  f files  c changes
// The shown tab is teal with black text and ends in *, the others in -. Each tab leads with
// its most urgent agent's mark: a braille spinner (working), ! (blocked), ✓ (done), · (idle).
// Behavior kept from `tabs`: drag to reorder, double-click to rename, right-click menu,
// scroll to switch, the side panel remembered per space.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { fonts, spaces, panes, run, openOverlay, window, shared, layout } from "herdr";

const C = { bg: "#000000", text: "#dae0e3", mut: "#8a9499", dim: "#5a6368", line: "#262c30", acc: "#2ee6c5",
  hover: "#11221f", working: "#2ee6c5", blocked: "#ff4775", done: "#ffb547" };
const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const BLINK = { from: 0.3, to: 1, period: 900 };

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}


// Done is a check mark: the Nerd Font one (nf-fa-check) when the machine has a Nerd Font,
// else ✓. Plex Mono has no ✓, and its fallback reads like a V.
let nerd;
const nerdFont = () => (nerd === undefined ? (nerd = fonts().find((f) => /Nerd Font Mono$/.test(f)) ?? fonts().find((f) => /Nerd Font/.test(f)) ?? null) : nerd);
const check = (color) => (nerdFont() ? div().font_family(nerdFont()).text_size(9).text_color(color).child("\uf00c") : div().text_color(color).child("✓"));
// A tab's mark; `ink` is the text color under it (black on the shown tab).
function mark(status, ink) {
  const cell = h_flex().w(9).flex_none().justify_center();
  if (status === "working") return cell.child(div().text_color(ink ?? C.working).frames(SPIN, 80));
  if (status === "blocked") return cell.child(div().font_weight(600).text_color(ink ?? C.blocked).loop("opacity", BLINK).child("!"));
  if (status === "done") return cell.child(check(ink ?? C.done));
  return cell.child(div().text_color(ink ?? C.dim).child("·"));
}

const stop = (_e, cx) => cx.stop_propagation();

export default class BrailleTabs extends View {
  init() {
    this.pressed = null;
    this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
  }

  // The side panel is remembered per space, as in Herdr's tab bar.
  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) { run("layout.select", { stack: "panel-body", child: want }); run("layout.show", { id: "panel" }); }
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  // "f files": a key letter in teal, then the word; lit while its panel is open.
  key(id, letter, word, action, on = false, tip) {
    return h_flex().id(id).flex_none().gap(4).items_center().px(4).h(20).cursor_pointer()
      .text_color(on ? C.text : C.mut).when(on, (el) => el.bg(C.hover)).hover((s) => s.text_color(C.text))
      .on_mouse_down("left", stop).on_click(action).when(Boolean(tip), (el) => el.tooltip(tip))
      .child(div().text_color(C.acc).child(letter)).child(word);
  }

  render() {
    const space = spaces().find((p) => p.active);
    const shown = space?.tabs ?? [];
    const w = window();
    const ps = panes();
    const mac = w?.platform === "macos";

    const item = (c, i) => {
      const program = ps.find((p) => p.tab === c.id && p.program?.agent)?.program ?? ps.find((p) => p.tab === c.id)?.program;
      const name = (/^(tb)?\d+$/.test(c.name) ? program?.name ?? "terminal" : c.name).toLowerCase().replace(/\s+/g, "-");
      const on = c.active;
      return h_flex().id(`tab-${c.id}`).h(20).px(6).gap(4).flex_none().items_center().text_size(11)
        .bg(on ? C.acc : C.bg).text_color(on ? "#000000" : C.text)
        .when(!on, (el) => el.hover((s) => s.bg(C.hover)))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = i; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from !== null && from !== i) run("tab.move", { id: shown[from].id, index: space.tabs.findIndex((x) => x.id === c.id) + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        .child(mark(c.status, on ? "#000000" : null))
        .child(div().max_w(200).truncate().child(`${i + 1}:${name}${c.zoomed ? "(z)" : ""}${on ? "*" : "-"}`));
    };

    const root = layout();
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    this.syncPanel(space, panel, body, enabled);
    const panelKey = (id, letter, word) => {
      const on = panel && !panel.hidden && body?.active === id;
      return this.key(`panel-${id}`, letter, word, () => {
        if (on) run("layout.hide", { id: "panel" });
        else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
      }, on, on ? `Close ${word}` : `Open ${word}`);
    };

    return h_flex().size_full().min_w(0).items_center().gap(4).px(8).bg(C.bg).border_b(1).border_color(C.line).text_size(10)
      // With the sidebar hidden, the macOS window buttons sit over the tab bar: leave them room.
      .when(mac && Boolean(find(root, "sidebar")?.hidden), (el) => el.pl(84))
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel((e) => { if (Math.abs(e.delta.y) >= 1) run(e.delta.y > 0 ? "tab.prev" : "tab.next"); })
      .child(div().flex_none().mr(4).text_size(11).text_color(C.acc).max_w(160).truncate().child(`[${space?.name ?? "—"}]`))
      // The tabs, +new and the gap share one scrolling row, so +new follows the last tab.
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).items_center().gap(2).overflow_x_scrollbar()
        .children(shown.map(item))
        .child(div().id("tab-new").flex_none().px(4).text_size(11).text_color(C.mut).cursor_pointer().hover((s) => s.text_color(C.acc))
          .on_mouse_down("left", stop).tooltip("New tab")
          .on_click(() => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 })).child("+new"))
        .child(div().flex_1().min_w(8)))
      .child(div().flex_none().mr(6).text_color(C.mut).child((space?.machine ?? "this computer").replace(/\s+/g, "-")))
      .when(enabled.includes("files"), (el) => el.child(panelKey("files", "f", "files")))
      .when(enabled.includes("changes"), (el) => el.child(panelKey("changes", "c", "changes")))
      .when(Boolean(w?.buttons), (el) => el
        .child(this.key("minimize", "_", "", () => run("window.minimize"), false, "Minimize"))
        .child(this.key("maximize", w.maximized ? "▫" : "□", "", () => run("window.maximize"), false, w.maximized ? "Restore" : "Maximize"))
        .child(this.key("close-window", "x", "", () => run("window.close"), false, "Close")));
  }
}
