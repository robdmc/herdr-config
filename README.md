# herdr-config

My Herdr setup: the t3 layout, a project-root patch for it, and the **Project Spaces** mod.

## New machine

1. Install Herdr (app + `hc`) and open it once.
2. `git clone <this repo> ~/rob/repos/herdr-config && ~/rob/repos/herdr-config/install.sh`

Needs `git jq rsync patch herdr-app`.

## Setting up with an agent (Claude Code)

Prerequisites the agent can't do for you: this repo pushed somewhere it can clone from, and Herdr installed
(app + `hc`, from herdr.dev) and opened once.

**New machine.** Paste this to the agent:

> Clone `<this repo's URL>` to `~/rob/repos/herdr-config`, read its `CLAUDE.md` and `herdr-notes.md`, then run
> `./install.sh`. It needs `git jq rsync patch herdr-app`; install any that are missing with Homebrew. Fix anything
> `install.sh` or `herdr-app check` reports, then confirm with `herdr-app status` that `errors` is empty.

Then press ⌘⇧L in Herdr for the Spaces view and add this machine's projects with the folder-plus button
(or ask the agent to write `~/.config/herdr-app/project-spaces/projects.json`, format below).

**Make the agent find these notes later.** Add this to `~/.claude/CLAUDE.md` on the new machine (it's how an agent
knows to read the setup notes whenever you mention Herdr):

```markdown
# Herdr desktop app

Only when I mention Herdr:
- To change the Herdr window (layouts, keybindings, panels/mods, themes), first read `~/.config/herdr-app/AGENTS.md`,
  plus `AGENTS.local.md` if it exists. It's ~95 KB, so read only the sections you need. Never edit `AGENTS.md`
  (Herdr overwrites it on start). Lasting notes about my setup go in `~/rob/repos/herdr-config/herdr-notes.md`
  (installed as `AGENTS.local.md`).
```

**After a t3 update, or when t3 has improvements you want:**

> Run `~/rob/repos/herdr-config/install.sh --update-t3` and fix anything it reports. If the project-root patch
> doesn't apply, fix it by hand against the new t3 and regenerate `patches/t3-project-root.patch` in the repo.

**Changing a mod or adding a customization:**

> Work in `~/rob/repos/herdr-config` (follow its `CLAUDE.md`): <what you want>. Run `./install.sh` afterwards,
> update `herdr-notes.md` and the README, and commit.

## After updating t3

`./install.sh --update-t3` pulls t3, runs its `update.sh`, then reapplies the patch, the mod and its layout block.

## Project Spaces

A Projects list above Spaces (non-inbox sidebar view). Click a project: go to its space, or create it from the template.
Heading buttons: save the shown space as a project; edit `projects.json`.
Hover a row and click × to remove its template, after a confirm dialog (its space stays open).

Templates are per machine, not in git: `~/.config/herdr-app/project-spaces/projects.json`

```json
{
  "projects": [
    { "name": "My App", "folder": "~/code/my-app", "command": "claude" },
    { "name": "Notes", "folder": "~/notes" },
    { "name": "API", "machine": "my-server", "folder": "~/code/api", "command": "claude" }
  ]
}
```

`machine` (a name from `hc machine ls`) makes the project's space live on that remote machine; `~` in its folder is that
machine's home. The list itself stays on this computer. Saving a remote space with the folder-plus button records its machine.
`command` (string) or `argv` (list) is optional; without one you get a shell. Optional `tab` names the first tab,
`task` is the agent's first message. Edit the mod here, then run `install.sh`.

## Short notifications

`mods/short-toast` is Herdr's toast, closing itself after 4 s (held open while hovered). Change `SHOW_MS` in its
`main.js`, then run `install.sh`. `install.sh` sets it as the t3 layout's `"toast"`.
