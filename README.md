# herdr-config

My customizations for [Herdr](https://herdr.dev), the terminal multiplexer for coding agents, with one script that
installs them on any Mac.

It sets up the [t3 layout](https://github.com/JinJieBeWater/herdr-t3) and adds four things on top of it:

| Piece | What you get |
|---|---|
| **Project Spaces** (`mods/project-spaces`) | A **Projects** list above Spaces in the sidebar. Click a project to go to its space, or to recreate it from a saved template (folder, command, even on a remote machine) if it's gone. |
| **Project-root patch** (`patches/t3-project-root.patch`) | ⌘T and every "new tab" button open at the space's project root, not wherever its terminals have `cd`'d to. Right-click a space to set or reset its root. |
| **Short notifications** (`mods/short-toast`) | Toasts (e.g. "agent needs you") close after 4 seconds instead of lingering. Hovering one keeps it open. |
| **`install.sh`** | Installs t3 if it's missing, applies all of the above, and can be run again safely. Running it again after a t3 update restores everything. |

## Why

In Herdr, a program exiting closes its pane, the last pane closes its tab, and the last tab closes its space. One
Ctrl-D too many and a carefully arranged space is gone, and closed spaces can't be restored. Project Spaces turns the
spaces you care about into templates, so getting one back is a single click.

## Requirements

- macOS with [Herdr](https://herdr.dev) (the app and its `hc` core) installed and opened at least once
- `git`, `jq`, `rsync` and `patch` (`brew install jq`; the others ship with macOS)

## Install

```sh
git clone https://github.com/robdmc/herdr-config.git
cd herdr-config
./install.sh
```

The clone can live anywhere. `install.sh` works out its own location and installs into `~/.config/herdr-app`
(or `$HERDR_APP_HOME`). In order, it:

1. installs the t3 layout if it isn't there (a clone in `vendor/herdr-t3`, git-ignored) and switches to it
2. applies the project-root patch to t3's mods
3. copies `project-spaces` and `short-toast` into `~/.config/herdr-app/mods`. These are real copies, because Herdr
   doesn't load a mod's icons through a symlink. Project Spaces also gets a few helper files copied from t3, so its
   rows look like t3's.
4. adds the Projects block above Spaces in the t3 layout and makes `short-toast` the layout's notification mod
5. installs `herdr-notes.md` as `~/.config/herdr-app/AGENTS.local.md`, notes that coding agents read when they work
   on Herdr
6. runs `herdr-app check` on each mod

### After updating t3

t3's own `update.sh` rewrites its layout and mods, which drops everything above. Use this instead:

```sh
./install.sh --update-t3
```

It pulls t3, runs its update, then puts everything back. If the project-root patch no longer applies cleanly,
`install.sh` says so and the patch needs updating by hand.

## Project Spaces

In Herdr, press **⌘⇧L** to switch t3's sidebar from Inbox to the Spaces view. **Projects** is at the top.

- **Click a project** to go to its space if it's open (green dot), or to create one from the template if it isn't.
- **Folder-plus button** saves the space you're in as a project: its name, its folder, and its machine if remote.
- **Pencil button** opens `projects.json` in `$VISUAL`/`$EDITOR`, or TextEdit if neither is set.
- **Hover a row, then ×** removes the template after a confirmation. The space itself is left open.

Templates are per machine and live outside the repo, in `~/.config/herdr-app/project-spaces/projects.json`:

```json
{
  "projects": [
    { "name": "My App", "folder": "~/code/my-app", "command": "claude" },
    { "name": "Notes", "folder": "~/notes" },
    { "name": "API", "machine": "my-server", "folder": "~/code/api", "command": "claude", "tab": "agent" }
  ]
}
```

| Field | Required | Meaning |
|---|---|---|
| `name` | yes | The space's name. A project is identified by its name plus its machine. |
| `folder` | yes | Where the space's terminals start. `~` is the home folder of the machine the space runs on. |
| `machine` | no | A machine from `hc machine ls`. The space is created there; the list stays on this computer. |
| `command` / `argv` | no | The program to start, as a string or a list. Without one you get a shell. Programs run inside your shell, so exiting one leaves a prompt rather than closing the space. |
| `tab` | no | The first tab's name. |
| `task` | no | The first message for an agent started by `command`. |

The file is watched, so hand edits show up immediately. Remote projects show their machine's name, and dim when that
machine is offline. Remote project spaces don't get a pinned project root, because the patch only handles local spaces.

## Short notifications

To change the duration, set `SHOW_MS` in `mods/short-toast/main.js` and run `./install.sh`.

## Setting this up with a coding agent

If you use Claude Code (or another agent), these prompts reproduce and maintain the setup.

**New machine** (after installing Herdr and opening it once):

> Clone `https://github.com/robdmc/herdr-config` to `~/rob/repos/herdr-config`, read its `CLAUDE.md` and
> `herdr-notes.md`, then run `./install.sh`. Install any missing tools with Homebrew. Fix anything `install.sh` or
> `herdr-app check` reports, then confirm with `herdr-app status` that `errors` is empty.

**So agents find the setup notes later**, add this to `~/.claude/CLAUDE.md`:

```markdown
# Herdr desktop app

Only when I mention Herdr:
- To change the Herdr window (layouts, keybindings, panels/mods, themes), first read `~/.config/herdr-app/AGENTS.md`,
  plus `AGENTS.local.md` if it exists. It's ~95 KB, so read only the sections you need. Never edit `AGENTS.md`
  (Herdr overwrites it on start). Lasting notes about my setup go in `~/rob/repos/herdr-config/herdr-notes.md`
  (installed as `AGENTS.local.md`).
```

**After a t3 update:**

> Run `~/rob/repos/herdr-config/install.sh --update-t3` and fix anything it reports. If the project-root patch
> doesn't apply, fix it against the new t3 and regenerate `patches/t3-project-root.patch` in the repo.

**Changing a mod or adding a customization:**

> Work in `~/rob/repos/herdr-config` (follow its `CLAUDE.md`): <what you want>. Run `./install.sh` afterwards,
> update `herdr-notes.md` and the README, and commit.

## Repository layout

```
install.sh                     installer; safe to run again (--update-t3 also updates t3)
mods/project-spaces/           the Projects list (main.js, mod.json, icons/)
mods/short-toast/              4-second notifications
patches/t3-project-root.patch  project-root patch for t3's mods
herdr-notes.md                 setup notes, installed as AGENTS.local.md
CLAUDE.md                      rules for agents working in this repo
```

Edit mods here, never in `~/.config/herdr-app/mods`, because `install.sh` overwrites those copies.

## Credits

- [herdr-t3](https://github.com/JinJieBeWater/herdr-t3) by JinJieBeWater (Apache-2.0). `patches/t3-project-root.patch`
  modifies its files, and Project Spaces copies its helper files in at install time; neither is committed here as a
  whole copy.
- `mods/short-toast` is adapted from the `toast` mod that ships with Herdr.
- The × icon is from [Lucide](https://lucide.dev) (ISC).
