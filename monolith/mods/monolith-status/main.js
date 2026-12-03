// Monolith status strip for the `monolith` layout, built from Herdr's `workspace-status` via bunker-status.
// 24 px of concrete grey under a 1 px rule:
//   herdr-core  this computer · main  10 spaces  12 agents  2 working  1 blocked        09:48  ⌘⇧P commands
// State counts show only when they aren't zero, in bold and their state's darker shade; blocked
// blinks. The palette key is the one keys.json binds, and clicking it opens the palette.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, agents, run, window, keys } from "herdr";

const C = { bg: "#d3d6ce", text: "#111310", mut: "#4a4f46", line: "#a9ada3", hover: "#c4c8bf",
  working: "#1f3dff", blocked: "#a32a00", done: "#005f4e" };
const BLINK = { from: 0.3, to: 1, period: 900 };

const pad = (n) => String(n).padStart(2, "0");
const clock = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export default class MonolithStatus extends View {
  init(_props, cx) {
    this.time = clock();
    cx.timer.every(10000, (cx) => {
      const now = clock();
      if (now !== this.time) { this.time = now; cx.notify(); }
    });
  }

  hint() {
    const mac = window()?.platform === "macos";
    const mod = { cmd: mac ? "⌘" : "Ctrl+", ctrl: mac ? "⌃" : "Ctrl+", shift: mac ? "⇧" : "Shift+", alt: mac ? "⌥" : "Alt+", option: mac ? "⌥" : "Alt+" };
    const b = keys().find((k) => k.section === "global" && k.action === "app.palette");
    const parts = b && b.keys.endsWith("--") ? [...b.keys.slice(0, -2).split("-"), "-"] : b?.keys.split("-");
    const key = parts && parts.map((p) => mod[p.toLowerCase()] ?? p.toUpperCase()).join("");
    return key ? `${key} commands` : "commands";
  }

  render() {
    const list = agents();
    const count = (s) => list.filter((a) => a.status === s).length;
    const working = count("working"), blocked = count("blocked"), done = count("done");
    const space = spaces().find((s) => s.active);
    const where = [space?.machine ?? "this computer", space?.branch].filter(Boolean).join(" · ");
    const bold = (text, color) => div().flex_none().font_weight(600).text_color(color).child(text);
    return h_flex().size_full().items_center().gap(16).px(12).bg(C.bg).border_t(1).border_color(C.line)
      .text_size(10).text_color(C.mut).whitespace_nowrap()
      .child(div().flex_none().font_weight(700).text_color(C.text).child("herdr-core"))
      .child(div().flex_shrink(1).min_w(0).truncate().child(where))
      .child(div().flex_none().child(`${spaces().length} spaces`))
      .child(div().flex_none().child(`${list.length} agents`))
      .when(working > 0, (el) => el.child(bold(`${working} working`, C.working)))
      .when(blocked > 0, (el) => el.child(bold(`${blocked} blocked`, C.blocked).loop("opacity", BLINK)))
      .when(done > 0, (el) => el.child(bold(`${done} done`, C.done)))
      .child(div().flex_1())
      .child(div().flex_none().text_color(C.text).child(this.time))
      .child(div().id("palette").flex_none().px(6).py(2).rounded(3).cursor_pointer().hover((s) => s.bg(C.hover))
        .tooltip("Command palette").on_click(() => run("app.palette")).child(this.hint()));
  }
}
