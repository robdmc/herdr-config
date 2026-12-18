<!-- dnote log. Append-only; written only by `notes checkpoint`, queried only through
`notes search` / `notes show` / `notes recent`. Every entry opens with a dnote sentinel comment
carrying its id and metadata, then a generated `##` heading, then free markdown. Never edit an
entry: a revision is a new entry with `supersedes`. -->

<!-- dnote:entry 2026-12-18.11135056
timestamp: 2026-12-17T22:05:35-05:00
parent_commit: "a5e4252"
headline: "t3 patch: new tabs open at the space's pinned project root"
-->
## 2026-12-18.11135056 · t3 patch: new tabs open at the space's pinned project root · a5e4252

New tabs in a t3 space (⌘T, the tab bar's +, the New menu, the space menu's "New tab") open at the space's project root, not its terminals' live cwd. The root is a pin in shared key `t3.roots` (`{spaceId: folder}`), falling back to the space's creation folder. Set or reset it by right-clicking a space (local spaces only).
Why: this edits t3's own code (`rootOf()` + `newTab()` in seven identical `mods/t3-*/project.js` copies, `KEY.roots` in each `store.js`, menu items in `t3-menu`), so it ships as a patch that `install.sh` reapplies after every t3 update. If upstream moves, the patch is fixed by hand and regenerated in the repo.
It predates this repo (it was in `~/.config/herdr-app/patches/`) and was brought in with the first commit.
refs: patches/t3-project-root.patch, herdr-notes.md "Patch: per-space project root", commit 31ec412

<!-- dnote:entry 2026-12-18.11135293
timestamp: 2026-12-17T22:05:35-05:00
marker: decision
parent_commit: "a5e4252"
headline: "Project Spaces: separate sibling mod, templates per machine outside git"
-->
## 2026-12-18.11135293 · [decision] · Project Spaces: separate sibling mod, templates per machine outside git · a5e4252

Project Spaces is a separate mod (`mods/project-spaces`), a sibling of t3's 12 mods, not a patch to `t3-spaces`. It adds a Projects list above Spaces: click a project to jump to its open space, or create the space from its template (name, folder, command). Templates live per machine in `~/.config/herdr-app/project-spaces/projects.json`, never in git.
Why: a sibling mod survives t3 updates untouched (only its layout block needs re-adding), whereas a patch must be reapplied. Templates stay out of git because different computers have different projects; rejected keeping `projects.json` in the repo. A subfolder lets the mod watch only that file, and keeps edits from reloading the mod.
Origin: the Ctrl-D incident (see the Ctrl-D finding) lost three spaces; a template makes a space cheap to recreate.
Seeded from git history and the 2026-12-17 Claude session; built in 31ec412.
refs: mods/project-spaces/main.js, herdr-notes.md "Project Spaces mod", commit 31ec412

<!-- dnote:entry 2026-12-18.11135529
timestamp: 2026-12-17T22:05:35-05:00
parent_commit: "a5e4252"
headline: "install.sh reapplies everything t3's update.sh wipes out"
-->
## 2026-12-18.11135529 · install.sh reapplies everything t3's update.sh wipes out · a5e4252

`install.sh` is the one entry point: it installs the t3 layout if missing (clone in git-ignored `vendor/herdr-t3`), reapplies `patches/t3-project-root.patch`, copies the mods into `~/.config/herdr-app`, adds the Projects block and toast choice to the t3 layout, installs `herdr-notes.md` as `AGENTS.local.md`, and runs `herdr-app check`. Re-running is harmless; `--update-t3` updates t3 then reapplies everything.
Why: t3's `update.sh` rewrites `layouts/herdr-t3.json` and `mods/t3-*`, dropping the patch, the Projects block and the toast choice, so every customization must be reapplyable in one command. A new machine needs only Herdr, a clone, and `./install.sh`.
Gotchas: mods are copied, not symlinked, because Herdr doesn't load a mod's SVGs through a symlink. `mods/project-spaces/t3/` holds helpers copied from `mods/t3-spaces` at each install (Herdr mods can't import each other), so t3 helper updates flow in; `herdr-app check` catches breakage. If `AGENTS.local.md` has edits not in the repo, install backs it up first.
refs: install.sh, herdr-notes.md "Rules", CLAUDE.md, commit 31ec412

<!-- dnote:entry 2026-12-18.11135765
timestamp: 2026-12-17T22:05:35-05:00
marker: decision
parent_commit: "a5e4252"
headline: "Removing a project: hover x and a confirm dialog, not an undo toast"
-->
## 2026-12-18.11135765 · [decision] · Removing a project: hover x and a confirm dialog, not an undo toast · a5e4252

Removing a project: hover its row and an × appears; clicking opens Herdr's confirm dialog ("Remove X from Projects?"). Only the template is removed; an open space for it stays open.
Why: the user asked for a confirmation dialog. Rejected the first version, an immediate remove with an 8 s Undo toast, which also only worked while the sidebar was in Spaces view (Herdr delivers mod commands only to mods on screen).
refs: mods/project-spaces/main.js, mods/project-spaces/icons/x.svg, commit 31ec412

<!-- dnote:entry 2026-12-18.11136004
timestamp: 2026-12-17T22:05:36-05:00
marker: decision
parent_commit: "a5e4252"
headline: "short-toast mod: notifications close after 4 s (Herdr has no setting)"
-->
## 2026-12-18.11136004 · [decision] · short-toast mod: notifications close after 4 s (Herdr has no setting) · a5e4252

Notifications (e.g. "agent needs attention") close after 4 s via the `short-toast` mod, a copy of Herdr's shipped `toast` mod set as the t3 layout's root `"toast"`. It stays open while hovered and closes 1.5 s after the pointer leaves. Duration is `SHOW_MS` in its main.js.
Why: Herdr has no setting for toast duration (its toasts close themselves, timing undocumented), so replacing the toast mod was the only lever. Applies to every notification in the t3 layout, not just agent alerts. Not live-tested at the time: Herdr has no command to post a test notification.
refs: mods/short-toast/main.js, install.sh, commit 31ec412

<!-- dnote:entry 2026-12-18.11136245
timestamp: 2026-12-17T22:05:36-05:00
marker: decision
parent_commit: "a5e4252"
headline: "Repo is public: nothing machine- or work-specific in it"
-->
## 2026-12-18.11136245 · [decision] · Repo is public: nothing machine- or work-specific in it · a5e4252

The repo is public at github.com/robdmc/herdr-config, so it holds nothing machine- or work-specific: no remote machine names or hosts, no real project paths (examples use `~/code/my-app`), no work identifiers. Those live in `~/.config/herdr-app` (`projects.json`, core state). Commits are authored as the personal gmail address, not the work one.
Why: the user wanted it shareable. Before the first push, history was squashed so old paths weren't in any commit, author emails were rewritten, and every file and commit was scanned for work and host identifiers. The README was rewritten for a public audience, crediting t3 (Apache-2.0). Open question at the time: `short-toast` copies Herdr's shipped toast mod, whose license is unstated (about 60 lines, low risk).
refs: CLAUDE.md (machine-specific rule), README.md, commits 8775751 b4d0e03

<!-- dnote:entry 2026-12-18.11136486
timestamp: 2026-12-17T22:05:36-05:00
marker: decision
parent_commit: "a5e4252"
headline: "Remote projects: local list points at spaces on remote machines"
-->
## 2026-12-18.11136486 · [decision] · Remote projects: local list points at spaces on remote machines · a5e4252

Projects can point at remote machines: a template's optional `"machine"` (a name from `hc machine ls`) creates its space on that machine, with `~` resolved to that machine's home. The Projects list itself stays local: a remote project is just a pointer, with nothing installed or synced on the remote side. Saving (promoting) a remote space records its machine.
Why: the user chose projects as a local concept that references remote projects. Rejected any remote-side store.
Details: identity key is `machine/name` (local: `name`), so the same name on two machines doesn't collide. Offline machines dim their rows and show a toast on click. Remote spaces get no pinned project root, since the root patch is local-only, so ⌘T opens at the terminal's cwd there.
refs: mods/project-spaces/main.js, herdr-notes.md "Project Spaces mod", commit a6ffa13

<!-- dnote:entry 2026-12-18.11136733
timestamp: 2026-12-17T22:05:36-05:00
parent_commit: "a5e4252"
headline: "Projects list is collapsible, collapsed by default"
-->
## 2026-12-18.11136733 · Projects list is collapsible, collapsed by default · a5e4252

The Projects list is collapsible and collapsed by default: clicking "Projects ›" folds it to the heading (project count, plus a green dot when one of their spaces is open), giving Spaces the room. State is kept in shared key `project-spaces.open`; `project-spaces.toggle` is bindable.
Why: the user works mostly in Spaces and expands Projects only to open a preconfigured space; expanded at the top it took too much room.
refs: mods/project-spaces/main.js, commit a5e4252

<!-- dnote:entry 2026-12-18.11136977
timestamp: 2026-12-17T22:05:36-05:00
marker: finding
parent_commit: "a5e4252"
headline: "Ctrl-D chain closes pane, tab, then space; no guard set up"
-->
## 2026-12-18.11136977 · [finding] · Ctrl-D chain closes pane, tab, then space; no guard set up · a5e4252

Ctrl-D in a shell's last pane closes the pane, then its tab, then its space. That's how Herdr works, not a setting. Closed spaces keep only a name and folder (`view.json` `recent`), but `hc` keeps finished terminals with their space, tab, last folder and scrollback (`hc read <id>`). That's enough to rebuild tabs, but not splits or the running programs.
Status: no guard is set up. The proposed fix, `IGNOREEOF` in `~/.bashrc` for Herdr terminals only, was never approved; it would belong in dotfiles, not this repo. Rejected binding ctrl-d in `keys.json`, because it would swallow Ctrl-D in every REPL.
Observed 2026-12-17: three spaces were lost this way, which motivated Project Spaces.
refs: herdr-notes.md "Not set up", ~/.config/herdr-app/AGENTS.md (pane/tab/space lifecycle)

<!-- dnote:entry 2026-12-18.11137222
timestamp: 2026-12-17T22:05:37-05:00
parent_commit: "a5e4252"
headline: "Custom input-highlight theme tried and reverted to default"
-->
## 2026-12-18.11137222 · Custom input-highlight theme tried and reverted to default · a5e4252

Terminal theme stays at Herdr's default. On 2026-12-17 a custom theme to make typed input stand out from agent output was tried (yellow text, then an amber background) and rolled back at the user's call. Nothing from it is in the repo.
Why: neither variant looked better than the default.
refs: none (no commit; the experiment was outside the repo)

<!-- dnote:entry 2026-12-18.11236339
timestamp: 2026-12-17T22:07:16-05:00
parent_commit: "93c4664"
headline: "enrolled in dnote"
-->
## 2026-12-18.11236339 · enrolled in dnote · 93c4664

Enrolled: purpose, three ground rules (edit-in-repo, no-machine-specifics, templates-per-machine), six files records and three resources are in state.yaml, all approved by the user. .gitignore is declined via ignore.
Why: the earlier seed entries record the history; this marks the point the packet's state was first filled in.
refs: _dnote_/state.yaml, entries 2026-12-18.11135056 through 2026-12-18.11137222

<!-- dnote:entry 2026-12-18.52160242
timestamp: 2026-12-18T09:29:20-05:00
marker: finding
parent_commit: "6b33d61"
headline: "Remote ssh helper opened a browser tab per Herdr reconnect; now guarded"
-->
## 2026-12-18.52160242 · [finding] · Remote ssh helper opened a browser tab per Herdr reconnect; now guarded · 6b33d61

Herdr's unattended reconnects to a remote machine run that host's ssh `ProxyCommand` on every attempt. A helper that started a browser sign-in whenever its token had expired opened about 50 sign-in tabs overnight and left 99 sign-in processes orphaned to launchd, the earliest at 02:13 and more every 20–40 min.

Why it compounds: herdr-core runs `ssh -o BatchMode=yes -o ConnectTimeout=10` with stderr on a pipe. ssh kills the ProxyCommand after 10 s, but the sign-in it started keeps waiting forever, and the next retry starts another one.

Fix (2026-12-18): the helper now allows one sign-in at a time (a pid lock), times it out after 10 min, runs it detached for background retries (no terminal on stderr), and opens the browser at most once per 6 h unless you run ssh from a terminal. Tested against a fake CLI: five retries gave one sign-in, the timeout freed the lock, and the throttle held. A real ssh then connected.

Gotcha: GNU coreutils come first on PATH, so `stat -f %m` broke. Use `/usr/bin/stat`.

refs: _dnote_/references/remote-browser-signin.md (the guards and a template); the helper itself is named by the host's ProxyCommand in ~/.ssh/config

<!-- dnote:entry 2026-12-18.52160619
timestamp: 2026-12-18T09:29:20-05:00
marker: decision
parent_commit: "6b33d61"
headline: "Per-host ssh helpers stay out of git and dnote; generic pattern only"
-->
## 2026-12-18.52160619 · [decision] · Per-host ssh helpers stay out of git and dnote; generic pattern only · 6b33d61

Per-host ssh helpers (the ProxyCommand scripts Herdr's remote connections depend on) stay out of git and out of dnote. dnote records only the generic pattern, in a reference doc anyone can adapt to a different remote.

Why: such a helper names work hosts, accounts and cloud projects, and this repo, `_dnote_/` included, is public (`no-machine-specifics`). No private dotfiles repo exists for it, and the user accepted it being untracked because it is work-specific. The rejected alternative was committing it here.

Consequence: on a fresh machine, recreate the helper from the reference doc's template and wire it into `~/.ssh/config` before `hc machine add`.

refs: _dnote_/references/remote-browser-signin.md; ground rule no-machine-specifics
