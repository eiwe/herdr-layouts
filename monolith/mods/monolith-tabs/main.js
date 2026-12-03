// Monolith tab bar for the `monolith` layout, built from Herdr's `tabs` mod via bunker-header.
// A 36 px concrete-grey bar of segmented keys:
//   [▂▆▄ 1 claude code ×]  ▁▁▁ 2 zsh  +                      dev / this computer  [files] [changes]
// The shown tab is a black key with light text; each tab leads with its most urgent agent's
// three-bar meter. Files and Changes are outlined keys, black while their panel is open.
// Behavior kept from `tabs`: drag to reorder, double-click to rename, right-click menu,
// scroll to switch, the side panel remembered per space.

import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, panes, run, openOverlay, window, shared, layout } from "herdr";

const C = { bg: "#d3d6ce", text: "#111310", mut: "#4a4f46", line: "#a9ada3", acc: "#1f3dff", hover: "#c4c8bf",
  onText: "#d3d6ce", onMut: "#b9bdb3" };
const G = { working: "#1f3dff", blocked: "#ff3d00", done: "#00806a", idle: "#8d9288" };
const BARS = { working: [5, 9, 6], blocked: [9, 9, 9], done: [9, 6, 3], idle: [3, 3, 3] };
const SWING = [{ from: 3, to: 9, period: 600 }, { from: 9, to: 3, period: 800 }, { from: 4, to: 8, period: 1000 }];
const BLINK = { from: 0.3, to: 1, period: 900 };

function meter(status, color) {
  const hs = BARS[status] ?? BARS.idle;
  const c = color ?? G[status] ?? G.idle;
  return h_flex().w(8).h(9).flex_none().items_end().gap(1)
    .when(status === "blocked", (el) => el.loop("opacity", BLINK))
    .children(hs.map((h, k) => {
      const bar = div().w(2).h(h).flex_none().bg(c);
      return status === "working" ? bar.loop("height", SWING[k]) : bar;
    }));
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

const stop = (_e, cx) => cx.stop_propagation();

export default class MonolithTabs extends View {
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

  key(id, label, action, on = false, tip) {
    return h_flex().id(id).h(22).px(10).flex_none().items_center().rounded(3).border(1)
      .border_color(on ? C.text : C.line).bg(on ? C.text : C.bg).text_color(on ? C.onText : C.text)
      .cursor_pointer().when(!on, (el) => el.hover((s) => s.bg(C.hover)))
      .on_mouse_down("left", stop).on_click(action).when(Boolean(tip), (el) => el.tooltip(tip)).child(label);
  }

  icon(id, file, action, tip) {
    return h_flex().id(id).w(24).h(22).flex_none().items_center().justify_center().rounded(3).text_color(C.text)
      .cursor_pointer().hover((s) => s.bg(C.hover)).on_mouse_down("left", stop).on_click(action).tooltip(tip)
      .child(svg(`mods/monolith-tabs/${file}.svg`).size(12));
  }

  render() {
    const space = spaces().find((p) => p.active);
    const shown = space?.tabs ?? [];
    const w = window();
    const ps = panes();
    const root = layout();
    const mac = w?.platform === "macos";

    const item = (c, i) => {
      const program = ps.find((p) => p.tab === c.id && p.program?.agent)?.program ?? ps.find((p) => p.tab === c.id)?.program;
      const name = (/^(tb)?\d+$/.test(c.name) ? program?.name ?? "terminal" : c.name).toLowerCase();
      const on = c.active;
      return h_flex().id(`tab-${c.id}`).h(24).px(10).gap(8).flex_none().items_center().rounded(3).text_size(11)
        .bg(on ? C.text : C.bg).text_color(on ? C.onText : C.text)
        .when(!on, (el) => el.hover((s) => s.bg(C.hover)))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = i; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from !== null && from !== i) run("tab.move", { id: shown[from].id, index: space.tabs.findIndex((x) => x.id === c.id) + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        .child(meter(c.status ?? "idle", on && c.status === "working" ? "#8fa0ff" : on && (!c.status || c.status === "idle") ? C.mut : undefined))
        .child(div().flex_none().text_color(on ? C.onMut : C.mut).child(String(i + 1)))
        .child(div().max_w(200).truncate().child(c.zoomed ? `${name} (zoomed)` : name))
        .when(on, (el) => el.child(div().id(`tab-close-${c.id}`).flex_none().text_color(C.onMut).cursor_pointer()
          .hover((s) => s.text_color(C.onText)).tooltip("Close tab")
          .on_mouse_down("left", stop).on_click(() => run("tab.close", { id: c.id })).child("×")));
    };

    const panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    this.syncPanel(space, panel, body, enabled);
    const panelKey = (id, label) => {
      const on = panel && !panel.hidden && body?.active === id;
      return this.key(`panel-${id}`, label, () => {
        if (on) run("layout.hide", { id: "panel" });
        else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
      }, on, on ? `Close ${label}` : `Open ${label}`);
    };

    return h_flex().size_full().min_w(0).items_center().gap(4).px(6).bg(C.bg).border_b(1).border_color(C.line).text_size(10)
      // With the sidebar hidden, the macOS window buttons sit over the tab bar: leave them room.
      .when(mac && Boolean(find(root, "sidebar")?.hidden), (el) => el.pl(84))
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel((e) => { if (Math.abs(e.delta.y) >= 1) run(e.delta.y > 0 ? "tab.prev" : "tab.next"); })
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).items_center().gap(4).overflow_x_scrollbar()
        .children(shown.map(item))
        .child(div().id("tab-new").w(24).h(24).flex_none().flex().items_center().justify_center().rounded(3).text_size(14)
          .text_color(C.text).cursor_pointer().hover((s) => s.bg(C.hover)).on_mouse_down("left", stop).tooltip("New tab")
          .on_click(() => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 })).child("+"))
        .child(div().flex_1().min_w(8)))
      .child(div().flex_none().mr(6).max_w(260).truncate().text_color(C.mut)
        .child(`${space?.name ?? "—"} / ${space?.machine ?? "this computer"}`))
      .when(enabled.includes("files"), (el) => el.child(panelKey("files", "files")))
      .when(enabled.includes("changes"), (el) => el.child(panelKey("changes", "changes")))
      .when(Boolean(w?.buttons), (el) => el
        .child(this.icon("minimize", "win-min", () => run("window.minimize"), "Minimize"))
        .child(this.icon("maximize", w.maximized ? "win-restore" : "win-max", () => run("window.maximize"), w.maximized ? "Restore" : "Maximize"))
        .child(this.icon("close-window", "win-close", () => run("window.close"), "Close")));
  }
}
