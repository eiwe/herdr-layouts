// Braille pane header for the `braille` layout, built from Herdr's `pane` mod via bunker-pane.
// One 20 px line that reads as the pane's top border:
//   claude code ~/dev ─────────────────────── ⠹ working ─ │ ─ z x
// Focused: the name in teal; otherwise white. The status word takes its state's color.
// The controls split right (│), split down (─), zoom (z) and close (x); each has a tooltip.
// Props from the app: { pane, terminal }. Click: focus the pane.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { fonts, panes, props, run, home } from "herdr";

const C = { bg: "#000000", text: "#dae0e3", mut: "#8a9499", dim: "#5a6368", line: "#394147", acc: "#2ee6c5",
  working: "#2ee6c5", blocked: "#ff4775", done: "#ffb547", idle: "#8a9499" };
const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const BLINK = { from: 0.3, to: 1, period: 900 };

// Done is a check mark: the Nerd Font one (nf-fa-check) when the machine has a Nerd Font,
// else ✓. Plex Mono has no ✓, and its fallback reads like a V.
let nerd;
const nerdFont = () => (nerd === undefined ? (nerd = fonts().find((f) => /Nerd Font Mono$/.test(f)) ?? fonts().find((f) => /Nerd Font/.test(f)) ?? null) : nerd);
const check = (color) => (nerdFont() ? div().font_family(nerdFont()).text_size(9).text_color(color).child("\uf00c") : div().text_color(color).child("✓"));

function mark(status) {
  const cell = h_flex().w(9).flex_none().justify_center();
  if (status === "working") return cell.child(div().text_color(C.working).frames(SPIN, 80));
  if (status === "blocked") return cell.child(div().font_weight(600).text_color(C.blocked).loop("opacity", BLINK).child("!"));
  if (status === "done") return cell.child(check(C.done));
  return cell.child(div().text_color(C.dim).child("·"));
}

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

export default class BraillePane extends View {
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
    const key = (id, label, tip, command, args) => div().id(id).flex_none().px(3).text_color(C.mut).cursor_pointer()
      .hover((s) => s.text_color(C.acc)).tooltip(tip)
      .on_click((_e, cx) => { cx.stop_propagation(); run(command, args); })
      .child(label);
    return h_flex().id(`pane-head-${pane}`).size_full().px(8).gap(6).items_center().bg(C.bg).text_size(10)
      .on_size_change((size, cx) => { if (Math.abs(size.width - this.width) > 1) { this.width = size.width; cx.notify(); } })
      .on_click(() => run("pane.focus", { pane }))
      .child(div().flex_none().max_w(220).truncate().text_size(11).text_color(lit ? C.acc : C.text).child(name))
      .child(div().flex_shrink(1).min_w(0).max_w(360).truncate().text_color(C.mut).child(folder(p.cwd)))
      .child(div().flex_1().min_w(10).h(1).bg(C.line))
      .when(Boolean(st), (el) => el
        .child(mark(st))
        .child(div().flex_none().text_color(C[st] ?? C.mut).child(st))
        .child(div().flex_none().w(8).h(1).bg(C.line)))
      .when(roomy, (el) => el
        .child(key(`ph-r-${pane}`, "│", "Split right", "pane.split", { direction: "right", pane }))
        .child(key(`ph-d-${pane}`, "─", "Split down", "pane.split", { direction: "down", pane }))
        .child(key(`ph-z-${pane}`, p.zoomed ? "Z" : "z", p.zoomed ? "Unzoom" : "Zoom", "pane.zoom", { pane }))
        .child(key(`ph-x-${pane}`, "x", "Close", "pane.close", { pane })));
  }
}
