// Monolith agents list for the `monolith` layout, built from Herdr's `agents` mod via bunker-agents
// and braille-agents. Agents in priority or grouped views; parents take their most urgent
// sub-agent's place. A viewed done agent stays in Done until left. Each agent is one 19 px row:
//   ▂▆▄ dev  herdr-layouts @auri        <1m
// led by a three-bar meter: moving cobalt bars (working), full orange bars (blocked, blinking),
// falling teal bars (done), low grey bars (idle).

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, terminals, panes, focused, spaces, run, theme, shared, setShared, setAgentOrder, openOverlay, closeOverlay, props, window, layout } from "herdr";

const C = { bg: "#d3d6ce", text: "#111310", mut: "#4a4f46", dim: "#8d9288", line: "#a9ada3", acc: "#1f3dff",
  on: "#111310", onText: "#d3d6ce", onMut: "#b9bdb3", hover: "#c4c8bf" };
// Meter colors, and darker shades for words in a state's color (4.5:1 on the grey).
const G = { working: "#1f3dff", blocked: "#ff3d00", done: "#00806a", idle: "#8d9288" };
const STATUS_COLOR = { working: "#1f3dff", blocked: "#a32a00", done: "#005f4e", idle: "#4a4f46" };
const BARS = { working: [5, 9, 6], blocked: [9, 9, 9], done: [9, 6, 3], idle: [3, 3, 3] };
const SWING = [{ from: 3, to: 9, period: 600 }, { from: 9, to: 3, period: 800 }, { from: 4, to: 8, period: 1000 }];
const BLINK = { from: 0.3, to: 1, period: 900 };

// Three 2 px bars, 1 px apart, bottom-aligned in 8 × 9 px. `color` overrides the state's.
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

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// To the rail (on macOS wide enough for the traffic lights), or back to the width it had.
function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  // Mods edited before the rail went by width still read the flag.
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 208) : window()?.platform === "macos" ? 76 : 44 });
}

const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();

function leadPanes(all) {
  const leads = new Map();
  for (const p of all) {
    if (!p.terminal) continue;
    const current = leads.get(p.tab);
    // First agent, else first focused terminal, else first terminal in the tab.
    if (!current || (!current.program?.agent && (p.program?.agent || (!current.focused && p.focused)))) leads.set(p.tab, p);
  }
  return leads;
}

function title(tab, l) {
  const prog = l?.program?.name;
  const live = clean(l?.title);
  const telling = live && live !== prog && !/^[~/]|^[A-Za-z]:\\/.test(live) && !live.includes("@") && live.toLowerCase() !== l?.program?.key;
  return (tab.name === prog || !tab.named) && telling ? live : tab.name;
}
const RANK = { blocked: 4, done: 3, working: 2, idle: 1 };
// A sub-agent without a pane isn't in agents(): its raw word, error counting as
// blocked. It's never done: it reports to its parent, and the parent's done is the news.
const kidStatus = (k, listed) => {
  const s = listed.get(k.address) ?? k.status;
  return s === "error" ? "blocked" : s === "done" ? "idle" : s;
};
const SORTS = [
  { id: "priority", label: "Priority", icon: "clock" },
  { id: "grouped", label: "Grouped by space", icon: "layers" },
];
const sortOf = () => SORTS.find((s) => s.id === shared("agents.sort")) ?? SORTS[0];
const SECTION = { 4: "blocked", 3: "done", 2: "working", 1: "idle" };
const SECTION_STATUS = { 4: "blocked", 3: "done", 2: "working", 1: "idle" };

function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// The agent's icon from the app's program table: a one-color glyph or a picture.
function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

export default class Agents extends View {
  init(_props, cx) {
    if (props()?.sortMenu) return;
    this.folded = new Set();
    // Each agent's last state and when it changed (ms), kept across restarts.
    this.changed = JSON.parse(localStorage.getItem("changed") ?? "{}");
    this.pendingPins = JSON.parse(localStorage.getItem("pins") ?? "[]");
    if (!this.pendingPins.length) localStorage.removeItem("pins");
    this.migratingPins = new Set();
    cx.timer.every(30000, (cx) => cx.notify());
  }

  // Stamps agents whose state changed. Done and idle count as one: looking at a
  // finished agent turns done into idle, and looking isn't the agent doing anything.
  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const s = a.status === "done" ? "idle" : a.status;
      if (this.changed[a.address]?.s === s) continue;
      this.changed[a.address] = { s, at: now };
      dirty = true;
    }
    if (!dirty) return;
    // Gone and old: the list alone is empty right after a start.
    const listed = new Set(list.map((a) => a.address));
    for (const [k, c] of Object.entries(this.changed)) if (!listed.has(k) && now - c.at > 30 * 86400000) delete this.changed[k];
    localStorage.setItem("changed", JSON.stringify(this.changed));
  }

  // Keep offline pins until their terminal returns, and keep each pending until
  // core echoes the label so a failed write doesn't erase the old pin.
  migratePins(all) {
    const listed = new Map(all.filter((t) => t.state === "live").map((t) => [t.address, t]));
    const pending = this.pendingPins.filter((address) => {
      const terminal = listed.get(address);
      if (!terminal) return true;
      if (terminal.labels?.["herdr.pinned"]) return false;
      if (!this.migratingPins.has(address)) {
        this.migratingPins.add(address);
        run("terminal.pin", { terminal: address, pinned: true });
      }
      return true;
    });
    if (pending.length === this.pendingPins.length) return;
    this.pendingPins = pending;
    if (pending.length) localStorage.setItem("pins", JSON.stringify(pending));
    else localStorage.removeItem("pins");
  }

  since(a) {
    return this.changed[a.address]?.at ?? 0;
  }

  // Looking at a done agent makes it idle; it stays with Done until you leave
  // it rather than drop away under you. Any other change moves it at once.
  hold(list) {
    const cur = list.find((a) => a.focused);
    const same = cur && cur.address === this.held?.address;
    // Arriving, or any change but done turning idle, sets what it was.
    if (!same || cur.status !== "idle") this.held = cur ? { address: cur.address, rank: RANK[cur.status] ?? 0 } : null;
  }

  rank(a) {
    const sawDone = a.address === this.held?.address && this.held.rank === RANK.done && a.status === "idle";
    return sawDone ? RANK.done : RANK[a.status] ?? 0;
  }

  sortMenu(t) {
    const on = sortOf().id;
    return v_flex()
      .w_full()
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .child(div().px(8).pt(4).pb(6).text_size(11).text_color(t.dim).child("Sort agents"))
      .children(SORTS.map((s) => h_flex()
        .id(`sort-${s.id}`)
        .h(31)
        .px(8)
        .gap(9)
        .rounded(7)
        .items_center()
        .text_color(t.foreground)
        .hover((el) => el.bg(t.hover))
        .on_click(() => {
          setShared("agents.sort", s.id);
          closeOverlay(props().overlay);
        })
        .child(svg(`mods/workspace-chrome/${s.icon}.svg`).size(14).flex_none().text_color(t.muted))
        .child(div().flex_1().child(s.label))
        .when(s.id === on, (el) => el.child(svg("mods/workspace-chrome/check.svg").size(14).flex_none().text_color(t.foreground)))));
  }

  peek(addr) {
    run("terminal.peek", { terminal: addr });
  }

  // Live sub-agents of `addr`, depth first, each with the tree lines in front of it.
  tree(all, addr, lead = []) {
    const kids = all.filter((k) => k.parent === addr && k.state === "live");
    return kids.flatMap((k, i) => {
      const last = i === kids.length - 1;
      return [
        { t: k, lines: [...lead, last ? "└" : "├"] },
        ...this.tree(all, k.address, [...lead, last ? "" : "│"]),
      ];
    });
  }

  // A sub-agent: tree lines as text, then its mark and name.
  subRow(t, s, shown) {
    const k = s.t;
    const st = kidStatus(k, this.listed);
    const on = k.address === shown;
    return h_flex()
      .id(`sub-${k.address}`)
      .pl(25)
      .pr(10)
      .h(19)
      .flex_none()
      .gap(6)
      .items_center()
      .text_size(10)
      .when(on, (el) => el.bg(C.hover))
      .hover((s) => s.bg(C.hover))
      .on_click(() => this.peek(k.address))
      .child(div().flex_none().text_color(C.dim).child(s.lines.map((l) => l || " ").join("")))
      .child(meter(st))
      .child(div().flex_1().min_w(0).truncate().text_color(on ? C.text : C.mut).child(k.name || k.template || k.program?.name || k.address));
  }


  render(cx) {
    const t = theme();
    if (props()?.sortMenu) return this.sortMenu(t);
    const collapsed = narrow();
    const sort = sortOf();
    let list = agents();
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    const all = terminals();
    this.migratePins(all);
    const shown = focused()?.agent;
    const now = Date.now();
    this.track(list, now);
    this.hold(list);
    const byPriority = sort.id === "priority";
    const urgency = new Map(list.map((a) => [a.address, Math.max(this.rank(a), ...this.tree(all, a.address).map((s) => RANK[kidStatus(s.t, this.listed)] ?? 0))]));
    const rankOf = (a) => urgency.get(a.address);
    if (byPriority) list = [...list].sort((x, y) => rankOf(y) - rankOf(x) || this.since(y) - this.since(x) || y.seq - x.seq);
    const pinned = list.filter((a) => a.pinned);
    const rest = list.filter((a) => !a.pinned);
    list = [...pinned, ...rest];
    setAgentOrder(list.map((a) => a.address));

    const withKids = (a, i) => {
      const subs = collapsed ? [] : this.tree(all, a.address);
      const r = row(a, i, subs);
      if (this.folded.has(a.address)) return [r];
      return [r, ...subs.map((s) => this.subRow(t, s, shown))];
    };

    // The fold chevron; folded, the count too, colored by the most urgent one.
    const fold = (a, subs) => {
      const sts = subs.map((s) => kidStatus(s.t, this.listed));
      const top = sts.reduce((m, s) => ((RANK[s] ?? 0) > (RANK[m] ?? 0) ? s : m), null);
      const open = !this.folded.has(a.address);
      return div()
        .id(`fold-${a.address}`)
        .flex_none()
        .text_size(10)
        .text_color(open ? C.mut : (STATUS_COLOR[top] ?? C.mut))
        .cursor_pointer()
        .hover((s) => s.text_color(C.acc))
        .tooltip(open ? "Fold its sub-agents" : "Show its sub-agents")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          open ? this.folded.add(a.address) : this.folded.delete(a.address);
          cx.notify();
        })
        .child(open ? "▾" : `▸${subs.length}`);
    };

    // A row reads "space \u00b7 detail": the detail is a tab someone named or the
    // agent's own title, never an automatic tab number unless two rows would
    // otherwise read the same.
    // Read the pane snapshot once: every host read copies the whole list into JS.
    const leads = leadPanes(panes());
    const tabLabels = new Map(spaces().flatMap(s => s.tabs).map(tab => [tab.id, title(tab, leads.get(tab.id))]));
    const labels = new Map(list.map(a => [a.address, tabLabels.get(a.tab) ?? (a.title || a.program?.name || "")]));
    const label = (a) => labels.get(a.address);
    const detail = new Map(list.map(a => [a.address, /^\d+$/.test(label(a)) ? null : label(a)]));
    const seen = {};
    for (const a of list) { const k = `${a.space_name}\u0000${detail.get(a.address) ?? ""}`; seen[k] = (seen[k] ?? 0) + 1; }
    for (const a of list) {
      if (detail.get(a.address) == null && seen[`${a.space_name}\u0000`] > 1) detail.set(a.address, label(a));
    }

    const row = (a, i, subs = []) => {
      const pic = icon(a.program, 16, t.foreground);
      const more = detail.get(a.address);
      // An agent on another machine (`vps/t7`) says which.
      const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
      if (collapsed) {
        return h_flex()
          .id(`ag-${a.address}`)
          .h(19)
          .mx(6)
          .rounded(3)
          .flex_none()
          .justify_center()
          .items_center()
          .gap(5)
          .text_size(10)
          .when(a.focused, (el) => el.bg(C.hover))
          .hover((s) => s.bg(C.hover))
          .tooltip(a.space_name || a.title || "")
          .on_click(() => run("pane.focus", { pane: a.pane }))
          .child(div().text_color(C.mut).child(String(i + 1)))
          .child(meter(a.status));
      }
      const when = this.since(a);
      const idle = a.status === "idle" && !a.focused;
      const isPinned = a.pinned;
      const pin = div()
        .id(`pin-${a.address}`)
        .flex_none()
        .text_color(C.mut)
        .cursor_pointer()
        .hover((s) => s.text_color(C.acc))
        .tooltip(isPinned ? "Unpin" : "Pin to the top")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          run("terminal.pin", { terminal: a.address, pinned: !isPinned });
          // The row moves away from under the pointer, and no hover-out comes.
          this.hovered = null;
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/${isPinned ? "pin-off" : "pin"}.svg`).size(11));
      // Under a space header the space goes without saying; an automatic tab number says nothing.
      // Without a space header above (priority, pinned) the row names its space.
      const full = byPriority || isPinned;
      const name = full ? a.space_name || label(a) : more ?? (/^\d+$/.test(label(a)) ? a.program?.name || label(a) : label(a));
      // Priority view: the space, then the detail in muted text; grouped: the detail alone.
      const tail = full ? [more, machine && `@${machine}`].filter(Boolean).join(" ") : machine ? `@${machine}` : "";
      return h_flex()
        .id(`ag-${a.address}`)
        .h(19)
        .mx(6)
        .px(4)
        .gap(7)
        .rounded(3)
        .flex_none()
        .items_center()
        .text_size(11)
        .when(a.focused, (el) => el.bg(C.hover))
        .cursor_pointer()
        .hover((s) => s.bg(C.hover))
        .on_hover((on, cx) => {
          if (on) this.hovered = a.address;
          else if (this.hovered === a.address) this.hovered = null;
          cx.notify();
        })
        .on_click(() => run("pane.focus", { pane: a.pane }))
        .child(meter(a.status))
        .child(div().flex_shrink(0).max_w(100).truncate().text_color(idle ? C.mut : C.text).when(a.focused, (el) => el.font_weight(600)).child(name))
        .child(div().flex_1().min_w(0).truncate().text_size(10).text_color(C.mut).child(tail))
        .when(subs.length > 0, el => el.child(fold(a, subs)))
        .when(this.hovered === a.address, el => el.child(pin))
        .when(this.hovered !== a.address && Boolean(when), el => el.child(div().flex_none().text_size(10).text_color(C.mut).child(duration(now - when))));
    };

    // Groups in list order: spaces (grouped) or priority sections. Agents of a
    // space are next to each other in agents(), so neighbours make a group.
    const groups = pinned.length ? [{ id: "pinned", label: "Pinned", status: null, members: pinned }] : [];
    for (const a of rest) {
      const r = rankOf(a) || RANK.idle;
      const id = byPriority ? `sec-${r}` : `sp-${a.space}`;
      if (groups.at(-1)?.id === id) groups.at(-1).members.push(a);
      else groups.push({ id, label: byPriority ? SECTION[r] : a.space_name || "", status: byPriority ? SECTION_STATUS[r] : null, members: [a] });
    }

    // A group's header; it folds the group. Folded, it says how many and the most urgent state.
    const header = (g) => {
      const open = !this.folded.has(g.id);
      const top = g.members.reduce((m, a) => ((RANK[a.status] ?? 0) > (RANK[m] ?? 0) ? a.status : m), null);
      return h_flex()
        .id(g.id)
        .px(10)
        .mt(5)
        .h(18)
        .flex_none()
        .gap(7)
        .items_center()
        .text_size(10)
        .cursor_pointer()
        .hover((s) => s.opacity(0.8))
        .on_click((_e, cx) => {
          open ? this.folded.add(g.id) : this.folded.delete(g.id);
          cx.notify();
        })
        .when(byPriority && Boolean(g.status), (el) => el.child(meter(g.status)))
        .child(div().truncate().font_weight(700).text_color(C.text).child(g.label))
        .child(div().text_color(C.mut).child(String(g.members.length)))
        .child(div().flex_1())
        .when(!open, (el) => el
          .when(!byPriority && top, (el) => el.child(meter(top)))
          .child(div().text_color(C.mut).child("▸")));
    };
    const rows = collapsed
      ? list.flatMap(withKids)
      : groups.flatMap((g) => [header(g), ...(this.folded.has(g.id) ? [] : g.members.flatMap(withKids))]);

    const sorter = div()
      .id("ag-sort")
      .flex_none()
      .text_color(C.text)
      .hover((s) => s.text_color(C.acc))
      .on_click(() => openOverlay({ mod: "monolith-agents", kind: "popup", width: 200, height: 140, props: { sortMenu: true } }))
      .tooltip(`Sort agents: ${sort.label}`)
      .child(svg(`mods/workspace-chrome/${sort.icon}.svg`).size(11));
    // A 3 px black rule, then "agents /12" and the sort button: the same head as the spaces list.
    const head = v_flex().flex_none().mx(10).mt(4)
      .child(div().h(3).bg(C.text))
      .child(h_flex().h(22).gap(6).items_center().text_size(10)
        .child(div().font_weight(700).text_color(C.text).child("agents"))
        .child(div().text_color(C.mut).child(`/${list.length}`))
        .child(div().flex_1())
        .child(sorter));
    return v_flex()
      .size_full()
      .min_h(0)
      .bg(C.bg)
      .when(!collapsed, (el) => el.child(head))
      .when(list.length === 0 && !collapsed, (el) =>
        el.child(div().px(10).pt(4).text_size(10).text_color(C.mut).child("No agents yet. An agent shows here once it reports its status.")),
      )
      .child(v_flex().id("ag-list").flex_1().min_h(0).pb(6).overflow_y_scrollbar().children(rows));
  }
}
