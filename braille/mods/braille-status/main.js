// Braille status line for the `braille` layout, built from Herdr's `workspace-status` via bunker-status.
// 22 px, in the style of a tmux status line:
//   herdr-core  this-computer:main │ 10 spaces            2 working  1 blocked  12 agents │ 09:48 2026-12-03  ⌘⇧P
// The counts show only when they aren't zero; blocked blinks. The palette key is the one
// keys.json binds, and clicking it opens the palette.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, agents, run, window, keys } from "herdr";

const C = { bar: "#0d1214", text: "#dae0e3", mut: "#8a9499", line: "#262c30", acc: "#2ee6c5",
  working: "#2ee6c5", blocked: "#ff4775", done: "#ffb547" };
const BLINK = { from: 0.3, to: 1, period: 900 };

const pad = (n) => String(n).padStart(2, "0");
const stamp = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export default class BrailleStatus extends View {
  init(_props, cx) {
    this.time = stamp();
    cx.timer.every(10000, (cx) => {
      const now = stamp();
      if (now !== this.time) { this.time = now; cx.notify(); }
    });
  }

  // The palette key as actually bound, not a hardcoded one.
  hint() {
    const mac = window()?.platform === "macos";
    const mod = { cmd: mac ? "⌘" : "Ctrl+", ctrl: mac ? "⌃" : "Ctrl+", shift: mac ? "⇧" : "Shift+", alt: mac ? "⌥" : "Alt+", option: mac ? "⌥" : "Alt+" };
    const b = keys().find((k) => k.section === "global" && k.action === "app.palette");
    const parts = b && b.keys.endsWith("--") ? [...b.keys.slice(0, -2).split("-"), "-"] : b?.keys.split("-");
    return parts ? parts.map((p) => mod[p.toLowerCase()] ?? p.toUpperCase()).join("") : "commands";
  }

  render() {
    const list = agents();
    const count = (s) => list.filter((a) => a.status === s).length;
    const working = count("working"), blocked = count("blocked"), done = count("done");
    const space = spaces().find((s) => s.active);
    const where = `${(space?.machine ?? "this computer").replace(/\s+/g, "-")}${space?.branch ? `:${space.branch}` : ""}`;
    const sep = () => div().flex_none().text_color(C.line).child("│");
    const seg = (text, color) => div().flex_none().px(8).text_color(color ?? C.text).child(text);
    return h_flex().size_full().items_center().bg(C.bar).text_size(10).whitespace_nowrap()
      .child(h_flex().h_full().flex_none().px(8).items_center().bg(C.acc).text_color("#000000").child("herdr-core"))
      .child(div().flex_shrink(1).min_w(0).px(8).truncate().text_color(C.text).child(where))
      .child(sep())
      .child(seg(`${spaces().length} spaces`))
      .child(div().flex_1())
      .when(working > 0, (el) => el.child(seg(`${working} working`, C.working)))
      .when(blocked > 0, (el) => el.child(seg(`${blocked} blocked`, C.blocked).loop("opacity", BLINK)))
      .when(done > 0, (el) => el.child(seg(`${done} done`, C.done)))
      .child(seg(`${list.length} agents`, C.mut))
      .child(sep())
      .child(seg(this.time))
      .child(h_flex().id("palette").h_full().flex_none().px(8).items_center().bg(C.line).text_color(C.mut)
        .cursor_pointer().hover((s) => s.text_color(C.text)).tooltip("Command palette")
        .on_click(() => run("app.palette")).child(this.hint()));
  }
}
