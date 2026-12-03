// Braille spaces list for the `braille` layout, built from Herdr's `spaces` mod via bunker-spaces.
// Text-mode rows under a "── spaces ──── 10 +" rule, grouped by machine when more than one is known:
//   ▾ this computer                up +
//   ├ ⠹ dev            main         1
//   └ ! wattcast       claude/full… 4
// One character says the space's most urgent agent: a braille spinner (working), ! (blocked),
// ✓ (done), · (idle), blank (no agent). After the name, only what's unusual: repo, branch,
// ahead/behind. Worktrees sit under their checkout. Click to switch, right-click for its menu,
// drag to reorder.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { fonts, spaces, machines, panes, run, openOverlay, exec, hc, shared, setShared, watchFolder, window, layout } from "herdr";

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

// Where a space is now: its first terminal's live folder, else where it was made.
// `ps`: panes(), read once by the caller (each read copies every pane).
function place(s, ps) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return ps.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}
const where = (s, ps) => JSON.stringify([s.machine ?? null, place(s, ps)]);
const base = (path) => path.replace(/\/+$/, "").split("/").pop();
// Changes made outside Herdr (an editor's save, a commit in another app): looked
// for this often, in repos the list shows, while the window is in front.
const FALLBACK = 60000;

// Braille colors: white text on black, teal accent, one color per agent state.
const C = { bg: "#000000", text: "#dae0e3", mut: "#8a9499", dim: "#5a6368", line: "#394147", acc: "#2ee6c5",
  on: "#17463e", hover: "#11221f", working: "#2ee6c5", blocked: "#ff4775", done: "#ffb547", idle: "#5a6368" };
const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const BLINK = { from: 0.3, to: 1, period: 900 };

// Row outlines are overlays at the row's edge, not borders (an absolute child's offsets
// count from inside a border, and negative ones are ignored). The shown row gets a teal ring;
// a blocked row pulses teal to red: loops animate opacity, not color, so a red ring sits on
// the teal one and fades in and out.
const PULSE = { from: 0, to: 1, period: 1200 };
const edge = (color) => div().absolute().left(0).top(0).right(0).bottom(0).border(1).border_color(color);
const ring = (el) => el.child(edge(C.acc));
const alarm = (el) => el.child(edge(C.blocked).loop("opacity", PULSE));


// Done is a check mark: the Nerd Font one (nf-fa-check) when the machine has a Nerd Font,
// else ✓. Plex Mono has no ✓, and its fallback reads like a V.
let nerd;
const nerdFont = () => (nerd === undefined ? (nerd = fonts().find((f) => /Nerd Font Mono$/.test(f)) ?? fonts().find((f) => /Nerd Font/.test(f)) ?? null) : nerd);
const check = (color) => (nerdFont() ? div().font_family(nerdFont()).text_size(9).text_color(color).child("\uf00c") : div().text_color(color).child("✓"));
// One character, 9 px wide, for an agent state; blank when there's no agent.
export function mark(status) {
  const cell = h_flex().w(9).flex_none().justify_center();
  if (status === "working") return cell.child(div().text_color(C.working).frames(SPIN, 80));
  if (status === "blocked") return cell.child(div().font_weight(600).text_color(C.blocked).loop("opacity", BLINK).child("!"));
  if (status === "done") return cell.child(check(C.done));
  if (status === "idle") return cell.child(div().text_color(C.idle).child("·"));
  return cell;
}

// "── label ─────────── 10 +": a section's head; the rule takes what the words leave.
export function rule(label, count, extra) {
  return h_flex().h(22).flex_none().px(8).gap(6).items_center().text_size(10)
    .child(div().text_color(C.line).child("──"))
    .child(div().text_color(C.text).child(label))
    .child(div().flex_1().min_w(8).h(1).bg(C.line))
    .child(div().text_color(C.acc).child(String(count)))
    .when(Boolean(extra), (el) => el.child(extra));
}

export default class Spaces extends View {
  init(_props, cx) {
    this.git = {}; // where() -> { name, branch, ahead, behind, repo, linked }, null: not a repo
    this.checked = {}; // where() -> when it was last looked at
    this.unsure = new Set(); // where()s git couldn't answer for (a machine away)
    this.pending = new Set(); // where()s to look at next
    this.busy = {}; // pane -> an agent working or a program in front of its shell
    this.ready = {}; // machine -> its layout was readable at the last look
    this.at = {}; // space -> its where() at the last look
    this.watching = new Set(); // local repos' git folders
    // Spaces made while this runs wait (at most a moment) for their git, so a
    // worktree appears under its repo instead of jumping there.
    this.shown = new Set(spaces().map((s) => s.id));
    this.born = {};
    this.pressed = null;
    this.over = null;
    this.machines = [];
    this.reconnecting = JSON.parse(localStorage.getItem("machines.reconnecting") ?? "{}");
    for (const state of Object.values(this.reconnecting)) state.busy = false;
    this.folded = new Set(JSON.parse(localStorage.getItem("machines.folded") ?? "[]"));
    this.refreshMachines(cx);
    cx.timer.every(15000, cx => this.refreshMachines(cx));
    // `git status` walks the whole tree, on another machine a process there:
    // only when its answer could have changed (see `due`).
    cx.timer.every(250, (cx) => this.checkNew(cx));
  }

  checkNew(cx) {
    const now = Date.now();
    const sp = spaces();
    for (const s of sp) if (!this.shown.has(s.id)) this.born[s.id] ??= now;
    const due = this.due(now, sp, panes());
    if (due.size) this.refreshGit(due, cx);
    if (sp.some((s) => !this.shown.has(s.id)) || this.orderingDue(now)) cx.notify();
  }

  // Places whose git could have changed: new ones (a new space, a cd), where a
  // command or an agent's turn just ended (a checkout, a commit, edits), those on
  // a machine that is back, and repos in view whose fallback is due.
  due(now, sp, ps) {
    // Moved there: what it knew of that place may be old.
    const at = {};
    for (const s of sp) at[s.id] = where(s, ps);
    const keys = new Set(Object.values(at).filter((k) => JSON.parse(k)[1]));
    const due = new Set([...keys].filter((k) => !(k in this.git)));
    for (const [id, k] of Object.entries(at)) if (this.at[id] && this.at[id] !== k && keys.has(k)) due.add(k);
    this.at = at;
    const spaceOf = {};
    for (const s of sp) for (const t of s.tabs ?? []) spaceOf[t.id] = s;
    const busy = {};
    for (const p of ps) {
      if (!p.terminal || !spaceOf[p.tab]) continue;
      busy[p.pane] = p.status === "working" || !(p.program?.shell || p.program?.agent);
      if (this.busy[p.pane] && !busy[p.pane]) this.sameRepo(at[spaceOf[p.tab].id], keys).forEach((k) => due.add(k));
    }
    this.busy = busy;
    for (const m of machines()) {
      const ready = m.layout === "ready";
      if (ready && this.ready[m.name] === false) for (const k of keys) if (JSON.parse(k)[0] === m.name) due.add(k);
      this.ready[m.name] = ready;
    }
    if (window()?.active) {
      for (const k of keys) {
        const asks = this.git[k] || this.unsure.has(k);
        if (asks && !this.folded.has(JSON.parse(k)[0]) && now - (this.checked[k] ?? 0) > FALLBACK) due.add(k);
      }
    }
    return due;
  }

  // `key` and the other places in its repo (a commit there moves their ahead/behind).
  sameRepo(key, keys) {
    const repo = this.git[key]?.repo;
    return [key, ...(repo ? [...keys].filter((k) => this.git[k]?.repo === repo) : [])];
  }

  refreshMachines(cx) {
    cx.spawn(async cx => {
      try { const r = await hc(["machine", "ls", "--json"]); if (r.code === 0) this.machines = (JSON.parse(r.stdout).machines ?? []).filter((m) => !m.temporary); } catch {}
      cx.notify();
    });
  }

  rebuilt(machine) {
    return machine?.state === "unreachable" && /^a different core answers there \("[^"]+"\)$/.test(machine.why ?? "");
  }

  reconnect(machine, cx) {
    const name = machine.name;
    if (this.reconnecting[name]?.busy) return;
    const state = this.reconnecting[name] ??= { machine, removed: false };
    state.busy = true;
    state.error = null;
    localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
    cx.notify();
    cx.spawn(async cx => {
      try {
        const ask = async args => {
          const r = await hc([...args, "--json"]);
          if (r.code !== 0) {
            let error;
            try { error = JSON.parse(r.stdout || r.stderr).error?.message; } catch {}
            throw new Error(error || r.stderr || r.stdout || "Couldn't connect.");
          }
        };
        if (!state.removed) {
          await ask(["machine", "rm", name]);
          state.removed = true;
          localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
        }
        const args = ["machine", "add"];
        if (machine.via) args.push("--via", machine.target);
        else args.push(machine.target);
        args.push("--name", name);
        if (machine.session) args.push("--session", machine.session);
        if (machine.temporary) args.push("--temp");
        await ask(args);
        this.folded.delete(name);
        localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
        delete this.reconnecting[name];
      } catch (e) {
        state.error = String(e.message ?? e);
        state.busy = false;
      }
      localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
      this.refreshMachines(cx);
      cx.notify();
    });
  }

  // One look at a time, each place once however often it was asked for meanwhile.
  refreshGit(keys, cx) {
    for (const k of keys) this.pending.add(k);
    if (this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      while (this.pending.size) {
        const keys = [...this.pending];
        this.pending.clear();
        for (const key of keys) await this.check(key, cx);
      }
      const used = new Set(Object.values(this.git).filter(Boolean).map((g) => JSON.parse(g.repo)).filter(([on]) => !on).map(([, repo]) => repo));
      for (const repo of this.watching) if (!used.has(repo)) this.watching.delete(repo);
      this.refreshing = false;
      cx.notify();
    });
  }

  // One place's git: branch, ahead/behind, its repo.
  async check(key, cx) {
    const [on, cwd] = JSON.parse(key);
    this.checked[key] = Date.now();
    this.unsure.delete(key);
    try {
      // No optional locks: a status that touched the index would wake the watch again.
      // Writes nothing under .git (index lock, fsmonitor cookie): watch() would wake on it.
      const r = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "status", "--porcelain=v2", "--branch"], { cwd, on });
      if (r.code !== 0) {
        // Only git's own "no" is remembered as no repo; anything else is asked again.
        if (!/not a git repository/i.test(r.stderr)) this.unsure.add(key);
        this.git[key] = null;
        return;
      }
      // The repo's own .git folder names it; a worktree's top differs from it.
      const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on });
      const common = await exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on });
      const repo = common.stdout.trim();
      const name = repo.endsWith("/.git") ? base(repo.slice(0, -5)) : base(repo).replace(/\.git$/, "");
      const info = { name, branch: null, ahead: 0, behind: 0, repo: JSON.stringify([on, repo]), linked: repo !== `${top.stdout.trim()}/.git` };
      for (const line of r.stdout.split("\n")) {
        if (line.startsWith("# branch.head ")) info.branch = line.slice(14);
        else if (line.startsWith("# branch.ab ")) {
          const [a, b] = line.slice(12).split(" ");
          info.ahead = Math.abs(parseInt(a, 10)) || 0;
          info.behind = Math.abs(parseInt(b, 10)) || 0;
        }
      }
      this.git[key] = info;
      if (!on) this.watch(repo, cx);
    } catch {
      // Couldn't ask (the machine is away): keep what it showed, look again later.
      this.git[key] ??= null;
      this.unsure.add(key);
    }
  }

  watch(repo, cx) {
    if (this.watching.has(repo)) return;
    this.watching.add(repo);
    cx.spawn(async (cx) => {
      try {
        while (this.watching.has(repo)) {
          await watchFolder(repo);
          const mine = JSON.stringify([null, repo]);
          if (this.watching.has(repo)) this.refreshGit(Object.keys(this.git).filter((k) => this.git[k]?.repo === mine), cx);
        }
      } catch { this.watching.delete(repo); }
    });
  }

  menu(w) {
    // A popup is as tall as its items; height is only the most.
    openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: w.id } } });
  }

  orderingDue(now) {
    return this.ordering && now - this.ordering.at >= 1000
      && this.ordering.machines.every(name => machines().some(m => m.name === name && m.layout === "ready"));
  }

  // Spaces in order, each worktree space moved under its main checkout's.
  ordered() {
    const sp = spaces(), ps = panes();
    const ready = (w) => this.shown.has(w.id) || where(w, ps) in this.git || Date.now() - (this.born[w.id] ??= Date.now()) > 1500;
    for (const w of sp) if (!this.shown.has(w.id) && ready(w)) this.shown.add(w.id);
    const list = sp.map((w, i) => ({ w, i, g: this.git[where(w, ps)] ?? null }));
    const mains = new Set(list.filter((r) => r.g && !r.g.linked).map((r) => r.g.repo));
    const nested = (r) => r.g?.linked && mains.has(r.g.repo);
    const out = [];
    const placed = new Set(); // repos whose worktrees are listed (under the first of its spaces)
    for (const r of list) {
      if (nested(r)) continue;
      out.push({ ...r, tree: null });
      if (!r.g || r.g.linked || placed.has(r.g.repo)) continue;
      placed.add(r.g.repo);
      const kids = list.filter((k) => nested(k) && k.g.repo === r.g.repo);
      kids.forEach((k, n) => out.push({ ...k, tree: n === kids.length - 1 ? "└─" : "├─" }));
    }
    // Simulate the batch so later indexes include earlier moves. An attempted
    // write can lose a sync conflict: allow the echo to settle before retrying.
    const order = sp.map(w => w.id);
    const target = out.map(r => r.w.id);
    const key = JSON.stringify([order, target, machines()]);
    if (order.every((id, i) => id === target[i])) {
      this.ordering = null;
    } else if (this.ordering?.key !== key || this.orderingDue(Date.now())) {
      const moved = new Set();
      this.ordering = { key, at: Date.now(), machines: [] };
      for (let i = 0; i < out.length; i++) {
        const from = order.indexOf(out[i].w.id);
        if (from === i) continue;
        run("space.move", { id: out[i].w.id, index: i + 1 });
        moved.add(out[i].w.machine ?? null);
        order.splice(i, 0, order.splice(from, 1)[0]);
      }
      this.ordering.machines = [...moved];
    }
    return out.filter(r => this.shown.has(r.w.id));
  }


  // The rows, under a header per machine once one isn't this computer.
  grouped(collapsed) {
    const rows = this.ordered();
    const draw = (r, last) => (collapsed ? this.compact(r) : this.row(r, last));
    // The last top-level row of a group closes its tree (└); worktree rows hang under their checkout.
    const drawAll = (list) => list.map((r, k) => draw(r, !list.slice(k + 1).some((n) => !n.tree)));
    const remote = [...new Set([...rows.map(r => r.w.machine).filter(Boolean), ...this.machines.map(m => m.name), ...Object.keys(this.reconnecting)])].sort();
    const loading = m => {
      const layout = machines().find(k => k.name === m)?.layout;
      return layout === "loading" || (!layout && this.machines.some(k => k.name === m && k.state === "connected"))
        || spaces().some(s => (s.machine ?? null) === m && !this.shown.has(s.id));
    };
    const loadingRow = m => div().id(`machine-loading-${m ?? "local"}`).h(18).flex_none().px(8).text_size(10).text_color(C.mut).child(collapsed ? "…" : "loading…");
    if (!remote.length) return loading(null) && !rows.length ? [loadingRow(null)] : drawAll(rows);
    const machineNames = [null, ...remote];
    return machineNames.flatMap((m) => {
      const mine = rows.filter((r) => (r.w.machine ?? null) === m);
      const repair = this.reconnecting[m];
      const machine = this.machines.find(k => k.name === m) ?? repair?.machine;
      const connected = !m || machine?.state === "connected";
      const rebuilt = this.rebuilt(machine) || !!repair;
      const folded = this.folded.has(m);
      const name = m ?? "this computer";
      const head = h_flex().id(`machine-${m ?? "local"}`).h(18).mt(2).flex_none().px(8).gap(6).items_center()
        .text_size(10).text_color(C.mut).cursor_pointer().hover(s => s.text_color(C.text))
        .on_click((_e, cx) => {
          folded ? this.folded.delete(m) : this.folded.add(m);
          localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
          cx.notify();
        })
        .child(div().flex_none().w(9).text_color(connected ? C.acc : C.dim).child(folded ? "▸" : "▾"))
        .child(div().flex_1().min_w(0).truncate().child(collapsed ? name.slice(0, 2) : name))
        .when(!collapsed && !connected && !rebuilt, el => el.child(div().flex_none().text_color(C.done).child((machine?.state ?? "asleep").replace(/_/g, " "))))
        .when(!collapsed && rebuilt, el => el.child(h_flex().flex_none().gap(6).items_center()
          .child(div().text_color(repair?.error ? C.blocked : C.done).child(repair?.error ? "error" : "rebuilt"))
          .child(div().id(`machine-connect-${m}`).text_color(C.acc).hover(s => s.text_color(C.text))
            .tooltip(repair?.error || "This machine was rebuilt or replaced. Click to connect to the new one.")
            .on_click((_e, cx) => { cx.stop_propagation(); this.reconnect(machine, cx); })
            .child(repair?.busy ? "connecting…" : ":connect"))))
        .when(!collapsed && connected, el => el.child(div().flex_none().child("up")))
        .when(!collapsed && connected, el => el.child(div().id(`machine-add-${m ?? "local"}`).flex_none().text_size(12).text_color(C.mut)
          .hover(s => s.text_color(C.acc)).tooltip(`New space on ${name}`)
          .on_click((_e, cx) => { cx.stop_propagation(); run("space.new", { machine: m ?? "" }); }).child("+")));
      const empty = h_flex().id(`machine-new-${m ?? "local"}`).h(18).flex_none().px(8).gap(6).items_center()
        .text_size(10).text_color(C.mut).hover(s => s.bg(C.hover).text_color(C.text))
        .on_click(() => run("space.new", { machine: m ?? "" }))
        .child(collapsed ? "+" : "└ + new space");
      if (!collapsed && rebuilt) return [head];
      return [head, ...(folded ? [] : mine.length ? drawAll(mine) : [loading(m) ? loadingRow(m) : empty])];
    });
  }

  // Only what's unusual, after the name: "herdr · spike ↑2 ↓1". The repo or branch goes
  // when the name already says it (a worktree is named after its branch), and master/main go.
  gitTail(g, tree, name) {
    const raw = g.branch ?? "detached";
    const same = (a) => a.toLowerCase() === name.toLowerCase();
    const branch = same(raw) || raw === "master" || raw === "main" ? "" : raw;
    const repo = tree || same(g.name) ? "" : g.name;
    const where = [repo, branch].filter(Boolean).join(" · ");
    return h_flex().flex_1().min_w(0).gap(4).items_center().text_size(10).text_color(C.mut)
      .child(div().min_w(0).truncate().child(where))
      .when(g.ahead > 0, (el) => el.child(div().flex_none().text_color(C.acc).child(`↑${g.ahead}`)))
      .when(g.behind > 0, (el) => el.child(div().flex_none().text_color(C.done).child(`↓${g.behind}`)));
  }

  row({ w, i, g, tree }, last) {
    const on = w.active;
    const fromIndex = this.pressed === null ? -1 : spaces().findIndex(s => s.id === this.pressed);
    return h_flex()
      .relative()
      .id(`space-${w.id}`)
      .h(18)
      .px(4)
      .gap(6)
      .flex_none()
      .items_center()
      .text_size(11)
      // The shown space: a 1 px teal outline, like the focused pane's border.
      .mx(4).when(on || w.status === "blocked", ring).when(w.status === "blocked", alarm)
      .when(!on, (el) => el.hover((s) => s.bg(C.hover)))
      .when(this.pressed === w.id && this.over !== w.id, (el) => el.opacity(0.5))
      .when(this.pressed !== null && this.over === w.id && this.pressed !== w.id, (el) => el.child(
        div().absolute().left(0).right(0).h(1).bg(C.acc)
          .when(fromIndex < i, line => line.bottom(0))
          .when(fromIndex > i, line => line.top(0)),
      ))
      .on_mouse_down("left", () => {
        this.pressed = w.id;
        this.over = w.id;
      })
      .on_mouse_move((_e, cx) => {
        const source = spaces().find(s => s.id === this.pressed);
        const over = source && (source.machine ?? null) === (w.machine ?? null) ? w.id : null;
        if (this.pressed !== null && this.over !== over) {
          this.over = over;
          cx.notify();
        }
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.pressed;
        const over = this.over;
        this.pressed = null;
        this.over = null;
        if (from !== null && over === w.id && from !== w.id) {
          const index = spaces().findIndex(s => s.id === w.id);
          if (index !== -1) run("space.move", { id: from, index: index + 1 });
        } else if (from === w.id) run("space.select", { id: w.id });
        cx.notify();
      })
      .on_mouse_down("right", () => this.menu(w))
      .child(div().flex_none().text_color(C.line).child(tree ? "│" : last ? "└" : "├"))
      .when(Boolean(tree), (el) => el.child(div().flex_none().text_color(C.line).child("└")))
      .child(mark(w.status))
      .child(div().flex_shrink(0).max_w(tree ? 96 : 110).truncate().text_color(on ? C.acc : C.text).child(w.name))
      .child(g ? this.gitTail(g, tree, w.name) : div().flex_1())
      .child(div().flex_none().text_size(10).text_color(C.mut).child(String(i + 1)));
  }

  compact({ w, i }) {
    return h_flex()
      .id(`space-${w.id}`)
      .h(18)
      .flex_none()
      .justify_center()
      .items_center()
      .gap(4)
      .text_size(10)
      .relative().mx(4).when(w.active || w.status === "blocked", ring).when(w.status === "blocked", alarm)
      .hover((s) => s.bg(C.hover))
      .on_click(() => run("space.select", { id: w.id }))
      .tooltip(w.name)
      .child(div().text_color(w.active ? C.acc : C.mut).child(String(i + 1)))
      .child(mark(w.status));
  }

  render() {
    const collapsed = narrow();
    const palette = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];
    const sp = spaces();
    // Space colors are shared with the other layouts' mods: keep giving new spaces one.
    const ids = new Set(sp.map(p => p.id));
    const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
    let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
    for (const p of sp) {
      if (kept[p.id] || p.name === "~") continue;
      const uses = c => Object.values(kept).filter(v => v === c).length;
      kept[p.id] = palette.reduce((best, c) => uses(c) < uses(best) ? c : best);
      changed = true;
    }
    if (changed) setShared("space.colors", kept);
    const plus = div().id("space-new").flex_none().text_size(12).text_color(C.mut).hover(s => s.text_color(C.acc))
      .tooltip("New space").on_click(() => run("space.new")).child("+");
    return v_flex().size_full().min_h(0).bg(C.bg)
      .child(collapsed
        ? h_flex().h(22).flex_none().justify_center().items_center().child(plus)
        : rule("spaces", sp.length, plus))
      .child(v_flex().flex_1().min_h(0).pb(6).overflow_y_scrollbar()
        .on_mouse_up("left", (_e, cx) => { this.pressed = null; cx.notify(); })
        .children(this.grouped(collapsed)));
  }
}
