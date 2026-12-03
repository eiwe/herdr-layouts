// Monolith pane header for the `monolith` layout, built from Herdr's `pane` mod via bunker-pane.
// A 24 px grey strip on top of each black terminal card:
//   ▂▆▄ claude code  ~/dev                                   working  ◫ ⊟ ⤢ ×
// Focused: the lighter grey of the frame, the name in bold; otherwise the darker panel grey.
// The status word is muted; the meter carries the color. Icons split right, split down,
// zoom and close; each has a tooltip. Props from the app: { pane, terminal }. Click: focus.

import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, home } from "herdr";

const C = { frame: "#d3d6ce", panel: "#c7cbc1", text: "#111310", mut: "#4a4f46", hover: "#b9bdb3" };
const G = { working: "#1f3dff", blocked: "#ff3d00", done: "#00806a", idle: "#8d9288" };
const BARS = { working: [5, 9, 6], blocked: [9, 9, 9], done: [9, 6, 3], idle: [3, 3, 3] };
const SWING = [{ from: 3, to: 9, period: 600 }, { from: 9, to: 3, period: 800 }, { from: 4, to: 8, period: 1000 }];
const BLINK = { from: 0.3, to: 1, period: 900 };

function meter(status) {
  const hs = BARS[status] ?? BARS.idle;
  const c = G[status] ?? G.idle;
  return h_flex().w(8).h(9).flex_none().items_end().gap(1)
    .when(status === "blocked", (el) => el.loop("opacity", BLINK))
    .children(hs.map((h, k) => {
      const bar = div().w(2).h(h).flex_none().bg(c);
      return status === "working" ? bar.loop("height", SWING[k]) : bar;
    }));
}

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

export default class MonolithPane extends View {
  init() { this.width = 0; }

  me() {
    return panes().find((p) => p.pane === props()?.pane);
  }

  render() {
    const p = this.me();
    if (!p) return div();
    const name = (p.name || ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell").toLowerCase();
    const st = p.status;
    const pane = p.pane;
    const lit = p.focused;
    const roomy = this.width === 0 || this.width > 420;
    const key = (id, icon, tip, command, args) => h_flex().id(id).w(20).h(18).flex_none().items_center().justify_center()
      .rounded(3).text_color(C.text).cursor_pointer().hover((s) => s.bg(C.hover)).tooltip(tip)
      .on_click((_e, cx) => { cx.stop_propagation(); run(command, args); })
      .child(svg(`mods/monolith-pane/${icon}.svg`).size(12));
    return h_flex().id(`pane-head-${pane}`).size_full().px(10).gap(8).items_center().bg(lit ? C.frame : C.panel).text_size(10)
      .on_size_change((size, cx) => { if (Math.abs(size.width - this.width) > 1) { this.width = size.width; cx.notify(); } })
      .on_click(() => run("pane.focus", { pane }))
      .when(Boolean(st), (el) => el.child(meter(st)))
      .child(div().flex_none().max_w(220).truncate().text_size(11).font_weight(lit ? 700 : 500).text_color(C.text).child(name))
      .child(div().flex_shrink(1).min_w(0).max_w(360).truncate().text_color(C.mut).child(folder(p.cwd)))
      .child(div().flex_1())
      .when(Boolean(st), (el) => el.child(div().flex_none().mr(4).text_color(C.mut).child(st)))
      .when(roomy, (el) => el
        .child(key(`ph-r-${pane}`, "split-right", "Split right", "pane.split", { direction: "right", pane }))
        .child(key(`ph-d-${pane}`, "split-down", "Split down", "pane.split", { direction: "down", pane }))
        .child(key(`ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", p.zoomed ? "Unzoom" : "Zoom", "pane.zoom", { pane }))
        .child(key(`ph-x-${pane}`, "close", "Close", "pane.close", { pane })));
  }
}
