# My Herdr setup

Source of truth: `~/rob/repos/herdr-config` (git). `install.sh` copies this file to `~/.config/herdr-app/AGENTS.local.md`.
**Edit notes here, not in AGENTS.local.md** (the next install replaces it), then run `install.sh`.

## Rules

- Change mods, the patch or these notes in the repo, then run `~/rob/repos/herdr-config/install.sh`.
  Never edit `~/.config/herdr-app/mods/project-spaces` or `mods/short-toast` directly: the next install overwrites them.
- **After any t3 update run `install.sh`** (or `install.sh --update-t3`, which updates t3 and reapplies everything).
  t3's `update.sh` rewrites `layouts/herdr-t3.json` and `mods/t3-*`, dropping the patch, the Projects block and the toast choice.

## t3 layout

- From https://github.com/JinJieBeWater/herdr-t3 (herdr.dev/layouts/JinJieBeWater/herdr-t3); `install.sh` installs it if missing
  (clone in the repo's `vendor/herdr-t3`, git-ignored).
- Files: `layouts/herdr-t3.json`, `layouts/herdr-t3.svg`, `mods/t3-*` (12 mods). Its `keys.json` is merged as its own sections
  (`layout:herdr-t3`, `mod:t3-*`, `mod:{help,confirm,prompt,machine-add,worktree,...}`); `global`/`terminal` untouched.
- `t3-chrome` rewrites `layouts/herdr-t3.json` itself on zoom change; that's expected.
- ⌘⇧L switches the sidebar between Inbox and the Spaces view (`t3-tabs.sidebar`).

## Patch: per-space project root (`patches/t3-project-root.patch`)

- ⌘T, the tab bar's +, New menu and space menu "New tab" open at the space's **project root**, not its terminals' live cwd.
  Root = pin in shared key `t3.roots` (`{spaceId: folder}`), else the space's creation `folder`.
- Set/clear: right-click a space → "Set project root" ("Focused terminal's folder" or "Choose folder…") / "Reset project root". Local spaces only.
- Code: `rootOf()` + `newTab()` in `mods/t3-*/project.js` (7 identical copies), `KEY.roots` in every `store.js`, menu items in
  `mods/t3-menu/main.js`; tests in t3-tabs/t3-menu/t3-new-menu `check-*.cjs`.
- If `install.sh` says it doesn't apply cleanly (upstream moved), fix by hand and regenerate the patch in the repo.

## Project Spaces mod (`mods/project-spaces`)

- A Projects list above Spaces in the Spaces view: click a project to go to its space, or create it from its template.
  Heading: save the shown space as a project; edit projects.json. Hover a row → × removes the template after a confirm dialog.
- Collapsed by default (only the heading: count, plus a green dot if a project's space is open). Click "Projects ›" to expand/collapse;
  state in shared key `project-spaces.open`. Bindable command: `project-spaces.toggle`.
- Templates: `~/.config/herdr-app/project-spaces/projects.json` (per machine, not in git):
  `{"projects":[{"name","folder","machine"?,"command"|"argv","tab"?,"task"?}]}`.
- Remote: optional `"machine"` (from `hc machine ls`). The list is local; such a project's space is made on that machine
  (`space.new {machine}`), `~` resolved via `exec(..., {on: machine})`. Identity key is `machine/name` (local: `name`).
  Offline machines (`machines()` layout `unavailable`) dim their rows. No root pin for remote spaces (the patch is local-only).
- Layout: block `projects` at the top of the `lists` column; it sizes itself with `layout.resize`.
- Shared keys: `project-spaces.links` (project key → space id); spaces it creates get their root pinned in `t3.roots`.
- `mods/project-spaces/t3/` holds helpers `install.sh` copies from `mods/t3-spaces` (real copies: Herdr doesn't load a mod's SVGs through a symlink).

## Short notifications (`mods/short-toast`)

- Herdr's toast, closing itself after 4 s (held open while hovered); set as the t3 layout's root `"toast"`. Duration: `SHOW_MS` in its main.js.

## Not set up

- Ctrl-D in a shell's last pane closes the pane, then its tab, then its space. No guard (`IGNOREEOF`) is set in `~/.bashrc`.
