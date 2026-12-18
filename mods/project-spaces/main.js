// Project Spaces: per-machine templates (name, folder, optional command, optional remote machine) listed above t3's Spaces.
// Click a project to go to its space, or, when it has none, to make one from the template (on its machine, if remote).
// The list is this computer's own; a project with "machine" points at a space on that machine (`hc machine ls`).
// Templates live in ~/.config/herdr-app/project-spaces/projects.json (this machine only, never in git).
// The helpers under ./t3/ are copied from t3-spaces by install.sh, so the rows look like t3's.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { checking, spaces, machines, panes, focused, run, exec, notify, theme, shared, setShared, layout, appHome, home, readTextFile, writeTextFile, watchFolder, nextCommand, openOverlay } from "herdr";
import * as fs from "fs/promises";
import { projectMark } from "./t3/project.js";
import { alpha } from "./t3/color.js";
import { button } from "./t3/button.js";
import { tip, glow } from "./t3/tip.js";
import { prepareSpace } from "./t3/space-arrival.js";

// t3-spaces' row metrics, so the two lists line up.
const ROW = 32, STACK = 1, PITCH = ROW + STACK, HEAD = 32, PAD_TOP = 4, PAD_BOTTOM = 8, MAX_ROWS = 8;
const BLOCK = "projects"; // this mod's block id in the layout (install.sh adds it)
const LINKS = "project-spaces.links"; // shared: { [project key]: space id } for spaces this mod made or saved
const OPEN = "project-spaces.open"; // shared: true while the list is expanded; unset or false, only its heading shows
const ROOTS = "t3.roots"; // the project-root patch's pins: { [space id]: folder }, where new tabs start
const ICONS = "mods/t3-spaces/icons";

const dir = () => `${appHome()}/project-spaces`;
const file = () => `${dir()}/projects.json`;
const expand = (p) => (p === "~" ? home() : p?.startsWith("~/") ? home() + p.slice(1) : p);
const tilde = (p) => { const h = home(); return p === h ? "~" : p?.startsWith(h + "/") ? "~" + p.slice(h.length) : p; };

// A project's identity: its name, and its machine when remote ("box/api"), so the same name can live on two machines.
const keyOf = (p) => (p?.machine ? `${p.machine}/${p.name}` : p?.name);
const machineOf = (p) => (typeof p?.machine === "string" && p.machine ? p.machine : null);

// "claude --model 'x y'" -> ["claude", "--model", "x y"]: quotes group, nothing else is shell syntax.
function words(s) {
  const out = [], re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(s))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

// `argv` (a list) wins over `command` (a string); neither: a plain shell.
function argvOf(p) {
  if (Array.isArray(p.argv) && p.argv.length) return p.argv.map(String);
  if (typeof p.command === "string" && p.command.trim()) return words(p.command);
  return null;
}

function parse(raw) {
  if (raw == null || !raw.trim()) return { projects: [], error: null };
  try {
    const d = JSON.parse(raw);
    const list = Array.isArray(d) ? d : d?.projects;
    if (!Array.isArray(list)) return { projects: [], error: 'needs a "projects" list' };
    // Shown by name A–Z whatever machine each is on (the same name on two machines: local first, then by machine).
    // Lowercased by hand: QuickJS has no Intl, so localeCompare ignores its options and compares code points.
    const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
    const byName = (a, b) => cmp(a.name.toLowerCase(), b.name.toLowerCase()) || cmp(machineOf(a) ?? "", machineOf(b) ?? "");
    return { projects: list.filter((p) => p && typeof p.name === "string" && p.name.trim() && typeof p.folder === "string"
      && (p.machine == null || typeof p.machine === "string")).sort(byName), error: null };
  } catch (e) {
    return { projects: [], error: String(e?.message ?? e) };
  }
}

const findNode = (n, id) => {
  if (!n || typeof n !== "object") return null;
  if (n.id === id) return n;
  for (const c of n.children ?? []) { const hit = findNode(c, id); if (hit) return hit; }
  return null;
};

export default class ProjectSpaces extends View {
  init(_props, cx) {
    this.raw = undefined;
    this.data = { projects: [], error: null };
    this.pending = new Map(); // project key -> { name, machine, folder, at }: made, waiting for its space to show up
    this.homes = new Map(); // remote machine -> its home folder, asked once (a promise until it answers)
    this.homeAsked = new Map(); // remote machine -> when the rows last asked for its home
    this.hot = null;
    this.overRow = null; // the row under the pointer, which shows its remove button
    this.fitted = null;
    // The confirm dialog's Confirm runs project-spaces.remove:<project key>; project-spaces.toggle (bindable) folds the list.
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command.startsWith("remove:")) await this.remove(command.slice("remove:".length), cx);
        else if (command === "toggle") this.toggle(cx);
      }
    });
    cx.spawn(async (cx) => {
      await this.reload(cx);
      if (checking()) return;
      try { await fs.mkdir(dir(), { recursive: true }); } catch {}
      // Hand edits show at once. Watches can be reclaimed, so each round re-reads before waiting again.
      for (;;) {
        try { await watchFolder(dir()); } catch { cx.timer.every(5000, (cx) => { this.reload(cx); }); return; }
        await this.reload(cx);
      }
    });
  }

  async reload(cx) {
    let raw = null;
    try { raw = await readTextFile(file()); } catch {}
    if (raw === this.raw) return;
    this.raw = raw;
    this.data = parse(raw);
    cx.notify();
  }

  // Edit the file as it is now (not as last drawn); a write that lost a race reads and tries again.
  async save(mutate, cx) {
    for (let i = 0; i < 3; i++) {
      let raw = null;
      try { raw = await readTextFile(file()); } catch {}
      let doc = {};
      if (raw && raw.trim()) {
        try { doc = JSON.parse(raw); } catch (e) {
          notify({ title: "projects.json isn't valid JSON", body: String(e?.message ?? e), level: "error" });
          return false;
        }
      }
      if (Array.isArray(doc)) doc = { projects: doc };
      if (!Array.isArray(doc.projects)) doc.projects = [];
      mutate(doc.projects);
      try {
        await fs.mkdir(dir(), { recursive: true });
        await writeTextFile(file(), JSON.stringify(doc, null, 2) + "\n", raw);
        await this.reload(cx);
        return true;
      } catch {}
    }
    notify({ title: "Couldn't save projects.json", body: file(), level: "error" });
    return false;
  }

  // `~` in a remote project's folder is that machine's home, asked of it once.
  async homeOn(machine) {
    if (!this.homes.has(machine)) {
      this.homes.set(machine, exec("sh", ["-c", 'printf %s "$HOME"'], { on: machine, timeout: 10000 })
        .then((r) => r.stdout.trim() || null).catch(() => null));
    }
    const found = await this.homes.get(machine);
    if (!found) this.homes.delete(machine); // unreachable now: ask again next time
    return found;
  }

  async folderOf(p) {
    const m = machineOf(p);
    if (!m) return expand(p.folder);
    if (p.folder !== "~" && !p.folder.startsWith("~/")) return p.folder;
    const h = await this.homeOn(m);
    return h ? (p.folder === "~" ? h : h + p.folder.slice(1)) : null;
  }

  spaceFor(p, sp, links) {
    const m = machineOf(p), id = links[keyOf(p)], here = sp.filter((s) => (s.machine ?? null) === m);
    return here.find((s) => s.id === id) ?? here.find((s) => s.named && s.name === p.name) ?? null;
  }

  // A remote machine's state, as Herdr's connection has it. Absent: no spaces there yet, so it's tried anyway.
  stateOf(p) {
    const m = machineOf(p);
    if (!m) return "ready";
    return machines().find((k) => k.name === m)?.layout ?? "unknown";
  }

  open(p, s, cx) {
    if (s) {
      prepareSpace(s.id);
      run("space.select", { id: s.id });
      return;
    }
    const m = machineOf(p);
    if (this.stateOf(p) === "unavailable") {
      notify({ title: `${m} is offline`, body: `Can't open ${p.name} until it's connected.`, level: "warning" });
      return;
    }
    cx.spawn(async () => {
      const folder = await this.folderOf(p);
      if (!folder) {
        notify({ title: `Couldn't reach ${m}`, body: `${p.name} wasn't opened.`, level: "warning" });
        return;
      }
      const argv = argvOf(p);
      this.pending.set(keyOf(p), { name: p.name, machine: m, folder, at: Date.now() });
      run("space.new", {
        name: p.name, folder, machine: m ?? "",
        ...(argv ? { argv } : {}),
        ...(typeof p.tab === "string" && p.tab ? { tab: p.tab } : {}),
        ...(typeof p.task === "string" && p.task ? { task: p.task } : {}),
      });
    });
  }

  // space.new returns nothing, so a made space is found by its name and machine once it arrives; then it's linked, and a
  // local one gets its root pinned (the project-root patch covers local spaces only).
  adopt(sp) {
    if (!this.pending.size) return;
    const links = { ...(shared(LINKS) ?? {}) }, roots = { ...(shared(ROOTS) ?? {}) };
    let changed = false;
    for (const [key, { name, machine, folder, at }] of this.pending) {
      const taken = new Set(Object.values(links));
      const s = sp.find((s) => (s.machine ?? null) === machine && s.name === name && !taken.has(s.id));
      if (s) {
        links[key] = s.id;
        if (!machine) roots[s.id] = folder;
        this.pending.delete(key);
        changed = true;
      } else if (Date.now() - at > 30000) this.pending.delete(key);
    }
    if (changed) {
      setShared(LINKS, links);
      setShared(ROOTS, roots);
    }
  }

  // The shown space becomes a project, here or on its remote machine: its pinned root (local), else the focused terminal's
  // folder, else where it was made. Folders under that machine's home are kept as ~/..., so they read the same anywhere.
  saveCurrent(cx) {
    const s = spaces().find((x) => x.active);
    if (!s) return;
    const m = s.machine ?? null, f = focused();
    const folder = (!m && (shared(ROOTS) ?? {})[s.id]) || (f?.space === s.id && f.cwd) || s.folder || (m ? "~" : home());
    const name = s.name === "~" ? "Home" : s.name;
    const key = keyOf({ name, machine: m });
    cx.spawn(async (cx) => {
      let shown = tilde(folder);
      if (m) {
        const h = await this.homeOn(m);
        shown = h && folder === h ? "~" : h && folder.startsWith(h + "/") ? "~" + folder.slice(h.length) : folder;
      }
      const ok = await this.save((list) => {
        const had = list.find((p) => keyOf(p) === key);
        if (had) had.folder = shown;
        else list.push({ name, ...(m ? { machine: m } : {}), folder: shown });
      }, cx);
      if (!ok) return;
      if (!s.named || s.name !== name) run("space.rename", { id: s.id, name });
      setShared(LINKS, { ...(shared(LINKS) ?? {}), [key]: s.id });
      if (!m) setShared(ROOTS, { ...(shared(ROOTS) ?? {}), [s.id]: folder });
      notify({ title: `Saved project ${name}`, body: `${m ? `${m}: ` : ""}${shown}. Add a "command" in projects.json to start an agent.`, level: "success" });
    });
  }

  // Asks first (Herdr's confirm dialog: Enter confirms, Esc cancels); Confirm comes back as remove:<name>.
  confirmRemove(p, s) {
    openOverlay({ mod: "confirm", kind: "dialog", width: 420, height: 170, props: {
      title: `Remove ${p.name}${machineOf(p) ? ` (${machineOf(p)})` : ""} from Projects?`,
      detail: s ? "Only the template goes. Its open space stays, with its terminals." : "Only the template goes; no files are touched.",
      command: { name: `project-spaces.remove:${keyOf(p)}` },
    } });
  }

  // Only the template goes: the project's space, if open, stays as it is.
  async remove(key, cx) {
    await this.save((list) => {
      const i = list.findIndex((x) => keyOf(x) === key);
      if (i >= 0) list.splice(i, 1);
    }, cx);
  }

  // In $VISUAL/$EDITOR in a new tab when one is set, else the system's text editor.
  edit(cx) {
    cx.spawn(async () => {
      if (this.raw == null) await this.save(() => {}, cx);
      let editor = "";
      try { editor = (await exec("sh", ["-c", 'printf %s "${VISUAL:-$EDITOR}"'])).stdout.trim(); } catch {}
      if (editor) run("tab.new", { name: "projects.json", folder: dir(), argv: [...words(editor), file()] });
      else {
        try { await exec("open", ["-t", file()]); } catch { try { await exec("xdg-open", [file()]); } catch {} }
      }
    });
  }

  // Collapsed by default: Spaces gets the room, and the list opens when a new space from a template is wanted.
  expanded() { return shared(OPEN) === true; }

  toggle(cx) {
    setShared(OPEN, !this.expanded());
    this.hot = null;
    cx.notify();
  }

  // The block fits its rows (up to MAX_ROWS, then it scrolls), or just its heading when collapsed. Only when that changes,
  // so a drag of its edge sticks.
  fit(n, open) {
    if (checking()) return;
    const want = open ? HEAD + PAD_TOP + PAD_BOTTOM + Math.min(Math.max(n, 1), MAX_ROWS) * PITCH - STACK : HEAD;
    if (this.fitted === want) return;
    this.fitted = want;
    const node = findNode(layout(), BLOCK);
    if (node && node.size?.px !== want) Promise.resolve().then(() => run("layout.resize", { id: BLOCK, px: want }));
  }

  row(p, s, t, ps, i) {
    const id = `project-${i}`, xid = `${id}-remove`, open = Boolean(s), on = Boolean(s?.active), over = this.overRow === id;
    const m = machineOf(p), argv = argvOf(p), offline = this.stateOf(p) === "unavailable";
    // A remote ~ is its machine's home once known (for the icon look-up there); until then the mark is the monogram.
    const known = m ? this.homes.get(m) : null;
    const folder = !m ? expand(p.folder) : typeof known === "string" && p.folder.startsWith("~") ? known + p.folder.slice(1) : p.folder;
    // Asked in the background at most once a minute per machine, so an unreachable one isn't asked on every draw.
    if (m && !offline && !this.homes.has(m) && !checking() && Date.now() - (this.homeAsked.get(m) ?? 0) > 60000) {
      this.homeAsked.set(m, Date.now());
      this.homeOn(m).then((h) => { if (h) this.homes.set(m, h); });
    }
    // tabs: [] so the mark goes by the project's folder, not wherever its terminals have cd'd to.
    const mark = projectMark("mods/t3-spaces", { id: `project:${keyOf(p)}`, name: p.name, folder, machine: m, tabs: [] }, 16, t, ps);
    // Hovered: remove. Otherwise a dot when its space is open. All three fill the same 20px, so the name never moves.
    const end = over
      ? tip(this, t, xid, `Remove ${p.name} from Projects`, button(t, xid, { icon: "mods/project-spaces/icons/x.svg", label: `Remove ${p.name}`, size: "micro", surface: "row", hot: this.hot === xid })
        .on_hover(glow(this, xid))
        .on_click((_e, cx) => { cx.stop_propagation(); this.overRow = null; this.confirmRemove(p, s); cx.notify(); }))
      : h_flex().w(20).h(20).flex_none().items_center().justify_center()
        .when(open, (el) => el.child(div().size(6).rounded_full().bg(t.ansi2)));
    const el = h_flex().id(id).h(ROW).w_full().flex_none().px(8).gap(10).items_center().rounded(8)
      .when(on, (el) => el.bg(t.selected))
      .when(!on, (el) => el.hover((st) => st.bg(t.hover)).active((st) => st.bg(t.selected)))
      .on_hover((on, cx) => {
        if (on) this.overRow = id;
        else if (this.overRow === id) this.overRow = null;
        glow(this, id)(on, cx);
      })
      .role("button").accessibility_label(`${open ? "Go to" : "Open"} ${p.name}${m ? ` on ${m}` : ""}`)
      .on_click((_e, cx) => this.open(p, s, cx))
      .child(div().flex_none().when(offline, (el) => el.opacity(0.5)).child(mark))
      .child(div().flex_1().min_w(0).truncate().font_medium().text_color(open ? alpha(t.foreground, "e6") : offline ? t.dim : t.muted).child(p.name))
      // Remote: its machine after the name, as t3 heads a machine's spaces.
      .when(Boolean(m), (el) => el.child(h_flex().flex_none().max_w(90).gap(4).items_center().text_size(12).text_color(t.dim)
        .child(svg(`${ICONS}/server.svg`).size(12).flex_none())
        .child(div().min_w(0).truncate().child(offline ? `${m} · offline` : m))))
      .child(end);
    const hint = [m ? `${m}:${p.folder}` : tilde(folder), argv ? argv.join(" ") : "shell"].join(" · ");
    return tip(this, t, id, open ? `Go to ${p.name}` : `Open ${p.name}`, el, { hint, delay: 600 });
  }

  render(cx) {
    const t = theme(), sp = spaces(), ps = panes(), links = shared(LINKS) ?? {};
    this.adopt(sp);
    const { projects, error } = this.data, open = this.expanded();
    this.fit(projects.length, open);
    const tool = (bid, label, icon, act) => tip(this, t, bid, label,
      button(t, bid, { icon: `${ICONS}/${icon}.svg`, label, size: "sm", surface: "chrome", hot: this.hot === bid })
        .on_hover(glow(this, bid)).on_click((_e, cx) => act(cx)));
    const note = (nid, text, color, act) => h_flex().id(nid).h(ROW).flex_none().px(8).gap(10).items_center().rounded(8).text_color(color)
      .when(Boolean(act), (el) => el.hover((st) => st.bg(t.hover)).on_click((_e, cx) => act(cx)))
      .child(div().min_w(0).truncate().child(text));
    const body = !open ? [] : error ? [note("projects-error", `projects.json: ${error}`, t.blocked, (cx) => this.edit(cx))]
      : projects.length ? projects.map((p, i) => this.row(p, this.spaceFor(p, sp, links), t, ps, i))
      : [note("projects-empty", "Save this space as a project", t.dim, (cx) => this.saveCurrent(cx))];
    // Collapsed, the heading still shows how many projects there are, and a dot when one of their spaces is open.
    const live = !open && projects.some((p) => this.spaceFor(p, sp, links));
    const fold = h_flex().id("projects-fold").flex_1().min_w(0).h(HEAD).gap(6).items_center().cursor_pointer()
      .role("button").accessibility_label(open ? "Collapse Projects" : "Expand Projects")
      .on_hover(glow(this, "projects-fold"))
      .on_click((_e, cx) => this.toggle(cx))
      .child(div().text_color(this.hot === "projects-fold" ? t.foreground : t.muted).child("Projects"))
      .child(svg(`${ICONS}/${open ? "chevron-down" : "chevron-right"}.svg`).size(12).flex_none().text_color(t.dim))
      .when(!open && projects.length > 0, (el) => el.child(div().text_color(t.dim).child(String(projects.length))))
      .when(live, (el) => el.child(div().size(6).rounded_full().bg(t.ansi2)));
    return v_flex().id("root").size_full().min_h(0).bg(t.chrome).text_size(14)
      .child(h_flex().id("projects-heading").h(HEAD).flex_none().pl(18).pr(8).items_center().justify_between().text_size(12).font_medium().text_color(t.dim)
        .child(tip(this, t, "projects-fold", open ? "Collapse Projects" : "Expand Projects", fold, { delay: 600 }))
        .child(h_flex().flex_none().items_center()
          .child(tool("project-save", "Save this space as a project", "folder-plus", (cx) => this.saveCurrent(cx)))
          .child(tool("project-edit", "Edit projects.json", "square-pen", (cx) => this.edit(cx)))))
      .when(open, (el) => el.child(v_flex().id("project-list").flex_1().min_h(0).overflow_y_scroll()
        .child(v_flex().id("project-rows").w_full().flex_none().px(8).pt(PAD_TOP).pb(PAD_BOTTOM).gap(STACK).children(body))));
  }
}
