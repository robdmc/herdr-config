// Project Spaces: per-machine templates (name, folder, optional command) listed above t3's Spaces.
// Click a project to go to its space, or, when it has none, to make one from the template.
// Templates live in ~/.config/herdr-app/project-spaces/projects.json (this machine only, never in git).
// The helpers under ./t3/ are copied from t3-spaces by install.sh, so the rows look like t3's.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { checking, spaces, panes, focused, run, exec, notify, theme, shared, setShared, layout, appHome, home, readTextFile, writeTextFile, watchFolder, nextCommand, openOverlay } from "herdr";
import * as fs from "fs/promises";
import { projectMark } from "./t3/project.js";
import { alpha } from "./t3/color.js";
import { button } from "./t3/button.js";
import { tip, glow } from "./t3/tip.js";
import { prepareSpace } from "./t3/space-arrival.js";

// t3-spaces' row metrics, so the two lists line up.
const ROW = 32, STACK = 1, PITCH = ROW + STACK, HEAD = 32, PAD_TOP = 4, PAD_BOTTOM = 8, MAX_ROWS = 8;
const BLOCK = "projects"; // this mod's block id in the layout (install.sh adds it)
const LINKS = "project-spaces.links"; // shared: { [project name]: space id } for spaces this mod made or saved
const ROOTS = "t3.roots"; // the project-root patch's pins: { [space id]: folder }, where new tabs start
const ICONS = "mods/t3-spaces/icons";

const dir = () => `${appHome()}/project-spaces`;
const file = () => `${dir()}/projects.json`;
const expand = (p) => (p === "~" ? home() : p?.startsWith("~/") ? home() + p.slice(1) : p);
const tilde = (p) => { const h = home(); return p === h ? "~" : p?.startsWith(h + "/") ? "~" + p.slice(h.length) : p; };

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
    return { projects: list.filter((p) => p && typeof p.name === "string" && p.name.trim() && typeof p.folder === "string"), error: null };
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
    this.pending = new Map(); // project name -> { folder, at }: made, waiting for its space to show up
    this.hot = null;
    this.overRow = null; // the row under the pointer, which shows its remove button
    this.fitted = null;
    // The confirm dialog's Confirm runs project-spaces.remove:<name>.
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command.startsWith("remove:")) await this.remove(command.slice("remove:".length), cx);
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

  spaceFor(p, sp, links) {
    const id = links[p.name];
    return sp.find((s) => s.id === id && !s.machine) ?? sp.find((s) => !s.machine && s.named && s.name === p.name) ?? null;
  }

  open(p, s) {
    if (s) {
      prepareSpace(s.id);
      run("space.select", { id: s.id });
      return;
    }
    const folder = expand(p.folder), argv = argvOf(p);
    this.pending.set(p.name, { folder, at: Date.now() });
    run("space.new", {
      name: p.name, folder, machine: "",
      ...(argv ? { argv } : {}),
      ...(typeof p.tab === "string" && p.tab ? { tab: p.tab } : {}),
      ...(typeof p.task === "string" && p.task ? { task: p.task } : {}),
    });
  }

  // space.new returns nothing, so a made space is found by its name once it arrives; then it's linked and its root pinned.
  adopt(sp) {
    if (!this.pending.size) return;
    const links = { ...(shared(LINKS) ?? {}) }, roots = { ...(shared(ROOTS) ?? {}) };
    let changed = false;
    for (const [name, { folder, at }] of this.pending) {
      const taken = new Set(Object.values(links));
      const s = sp.find((s) => !s.machine && s.name === name && !taken.has(s.id));
      if (s) {
        links[name] = s.id;
        roots[s.id] = folder;
        this.pending.delete(name);
        changed = true;
      } else if (Date.now() - at > 20000) this.pending.delete(name);
    }
    if (changed) {
      setShared(LINKS, links);
      setShared(ROOTS, roots);
    }
  }

  // The shown space becomes a project: its pinned root, else the focused terminal's folder, else where it was made.
  saveCurrent(cx) {
    const s = spaces().find((x) => x.active);
    if (!s) return;
    if (s.machine) {
      notify({ title: "Projects are for this computer's spaces", body: `${s.name} is on ${s.machine}.`, level: "warning" });
      return;
    }
    const f = focused();
    const folder = (shared(ROOTS) ?? {})[s.id] || (f?.space === s.id && f.cwd) || s.folder || home();
    const name = s.name === "~" ? "Home" : s.name;
    cx.spawn(async (cx) => {
      const ok = await this.save((list) => {
        const had = list.find((p) => p?.name === name);
        if (had) had.folder = tilde(folder);
        else list.push({ name, folder: tilde(folder) });
      }, cx);
      if (!ok) return;
      if (!s.named || s.name !== name) run("space.rename", { id: s.id, name });
      setShared(LINKS, { ...(shared(LINKS) ?? {}), [name]: s.id });
      setShared(ROOTS, { ...(shared(ROOTS) ?? {}), [s.id]: folder });
      notify({ title: `Saved project ${name}`, body: `${tilde(folder)}. Add a "command" in projects.json to start an agent.`, level: "success" });
    });
  }

  // Asks first (Herdr's confirm dialog: Enter confirms, Esc cancels); Confirm comes back as remove:<name>.
  confirmRemove(p, s) {
    openOverlay({ mod: "confirm", kind: "dialog", width: 420, height: 170, props: {
      title: `Remove ${p.name} from Projects?`,
      detail: s ? "Only the template goes. Its open space stays, with its terminals." : "Only the template goes; no files are touched.",
      command: { name: `project-spaces.remove:${p.name}` },
    } });
  }

  // Only the template goes: the project's space, if open, stays as it is.
  async remove(name, cx) {
    await this.save((list) => {
      const i = list.findIndex((x) => x?.name === name);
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

  // The block fits its rows (up to MAX_ROWS, then it scrolls). Only when the count changes, so a drag of its edge sticks.
  fit(n) {
    if (checking()) return;
    const want = HEAD + PAD_TOP + PAD_BOTTOM + Math.min(Math.max(n, 1), MAX_ROWS) * PITCH - STACK;
    if (this.fitted === want) return;
    this.fitted = want;
    const node = findNode(layout(), BLOCK);
    if (node && node.size?.px !== want) Promise.resolve().then(() => run("layout.resize", { id: BLOCK, px: want }));
  }

  row(p, s, t, ps, i) {
    const id = `project-${i}`, xid = `${id}-remove`, open = Boolean(s), on = Boolean(s?.active), over = this.overRow === id;
    const folder = expand(p.folder), argv = argvOf(p);
    // tabs: [] so the mark goes by the project's folder, not wherever its terminals have cd'd to.
    const mark = projectMark("mods/t3-spaces", { id: `project:${p.name}`, name: p.name, folder, machine: null, tabs: [] }, 16, t, ps);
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
      .role("button").accessibility_label(open ? `Go to ${p.name}` : `Open ${p.name}`)
      .on_click(() => this.open(p, s))
      .child(mark)
      .child(div().flex_1().min_w(0).truncate().font_medium().text_color(open ? alpha(t.foreground, "e6") : t.muted).child(p.name))
      .child(end);
    const hint = [tilde(folder), argv ? argv.join(" ") : "shell"].join(" · ");
    return tip(this, t, id, open ? `Go to ${p.name}` : `Open ${p.name}`, el, { hint, delay: 600 });
  }

  render(cx) {
    const t = theme(), sp = spaces(), ps = panes(), links = shared(LINKS) ?? {};
    this.adopt(sp);
    const { projects, error } = this.data;
    this.fit(projects.length);
    const tool = (bid, label, icon, act) => tip(this, t, bid, label,
      button(t, bid, { icon: `${ICONS}/${icon}.svg`, label, size: "sm", surface: "chrome", hot: this.hot === bid })
        .on_hover(glow(this, bid)).on_click((_e, cx) => act(cx)));
    const note = (nid, text, color, act) => h_flex().id(nid).h(ROW).flex_none().px(8).gap(10).items_center().rounded(8).text_color(color)
      .when(Boolean(act), (el) => el.hover((st) => st.bg(t.hover)).on_click((_e, cx) => act(cx)))
      .child(div().min_w(0).truncate().child(text));
    const body = error ? [note("projects-error", `projects.json: ${error}`, t.blocked, (cx) => this.edit(cx))]
      : projects.length ? projects.map((p, i) => this.row(p, this.spaceFor(p, sp, links), t, ps, i))
      : [note("projects-empty", "Save this space as a project", t.dim, (cx) => this.saveCurrent(cx))];
    return v_flex().id("root").size_full().min_h(0).bg(t.chrome).text_size(14)
      .child(h_flex().id("projects-heading").h(HEAD).flex_none().pl(18).pr(8).items_center().justify_between().text_size(12).font_medium().text_color(t.dim)
        .child(div().text_color(t.muted).child("Projects"))
        .child(h_flex().flex_none().items_center()
          .child(tool("project-save", "Save this space as a project", "folder-plus", (cx) => this.saveCurrent(cx)))
          .child(tool("project-edit", "Edit projects.json", "square-pen", (cx) => this.edit(cx)))))
      .child(v_flex().id("project-list").flex_1().min_h(0).overflow_y_scroll()
        .child(v_flex().id("project-rows").w_full().flex_none().px(8).pt(PAD_TOP).pb(PAD_BOTTOM).gap(STACK).children(body)));
  }
}
