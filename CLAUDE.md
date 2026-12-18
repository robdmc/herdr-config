# herdr-config

My Herdr customizations, installed into `~/.config/herdr-app` by `install.sh`. Read `herdr-notes.md` first.

- Edit here, never in `~/.config/herdr-app/mods/...`: `install.sh` overwrites the installed copies.
- After any change, run `./install.sh`. It runs `herdr-app check` on each mod; fix anything it reports.
  Then `herdr-app status` (its `errors`) and `herdr-app shot <file>` to see the window.
- `mods/project-spaces/t3/` is copied from `mods/t3-spaces` at install time: git-ignored, don't edit it.
- Mod API: `~/.config/herdr-app/AGENTS.md` (Herdr's manual; read only the sections you need, it's ~95 KB),
  plus `herdr.d.ts` and `gpui-kit.d.ts` there.
- Setup notes go in `herdr-notes.md` (installed as `~/.config/herdr-app/AGENTS.local.md`).
- Keep this repo free of anything machine-specific: no remote machine names or hosts (`hc machine ls`), no real
  project paths (examples use `~/code/my-app`). Those live in `~/.config/herdr-app` (`projects.json`, core state), not here.

@_dnote_/index.md
