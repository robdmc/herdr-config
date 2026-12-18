#!/bin/sh
# Installs my Herdr setup into a Herdr App home:
#   1. the t3 layout (github.com/JinJieBeWater/herdr-t3), if it isn't there yet
#   2. the project-root patch on t3's mods
#   3. the project-spaces mod, with t3-spaces' helpers copied beside it
#   4. its Projects block above Spaces in the t3 layout
#   5. short-toast (notifications that close after 4s) as the t3 layout's toast
#   6. herdr-notes.md as AGENTS.local.md, the setup notes agents read
# Safe to run again. Run it after every t3 update (t3's update.sh rewrites the layout and the t3 mods);
# `./install.sh --update-t3` pulls t3, runs its update.sh, then does the rest.
set -eu

repo=$(cd "$(dirname "$0")" && pwd)
app=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
t3_url=https://github.com/JinJieBeWater/herdr-t3
t3_src="$repo/vendor/herdr-t3"
mod=project-spaces
layout="$app/layouts/herdr-t3.json"
patch_file="$repo/patches/t3-project-root.patch"
# What main.js imports from ./t3/, plus what those import.
helpers="project.js store.js color.js space-arrival.js button.js tip.js"

update_t3=false
case "${1:-}" in
  --update-t3) update_t3=true ;;
  "") ;;
  *) echo "usage: $0 [--update-t3]" >&2; exit 2 ;;
esac

for tool in git jq rsync patch herdr-app; do
  command -v "$tool" >/dev/null || { echo "install needs $tool" >&2; exit 1; }
done
[ -d "$app" ] || { echo "no Herdr App home at $app: install Herdr and open it once first" >&2; exit 1; }

# 1. t3 ---------------------------------------------------------------------------------------------
fresh=false
{ [ -f "$layout" ] && [ -d "$app/mods/t3-spaces" ]; } || fresh=true
if $fresh || $update_t3; then
  if [ -d "$t3_src/.git" ]; then
    git -C "$t3_src" pull -q --ff-only
  else
    mkdir -p "$repo/vendor"
    git clone -q "$t3_url" "$t3_src"
  fi
  echo "t3: installing from $t3_src"
  HERDR_APP_HOME="$app" "$t3_src/scripts/update.sh"
else
  echo "t3: already installed (use --update-t3 to update it)"
fi

# 2. project-root patch -----------------------------------------------------------------------------
# t3's update.sh doesn't install its tests (check-*.cjs), so apply only the patch's hunks for the mods' code.
code_patch=$(mktemp)
trap 'rm -f "$code_patch"' EXIT
awk '/^diff /{ skip = ($0 ~ /check-[^ ]*\.cjs/) } !skip' "$patch_file" > "$code_patch"
patch_ok=true
if (cd "$app/mods" && patch -p1 -R -f -s --dry-run < "$code_patch" >/dev/null 2>&1); then
  echo "project-root patch: already applied"
elif (cd "$app/mods" && patch -p1 -f -s --dry-run < "$code_patch" >/dev/null 2>&1); then
  (cd "$app/mods" && patch -p1 -f -s < "$code_patch" >/dev/null)
  echo "project-root patch: applied"
else
  patch_ok=false
  echo "project-root patch: doesn't apply cleanly to this t3 version. Fix by hand:" >&2
  echo "  cd $app/mods && patch -p1 < $patch_file   (its check-*.cjs hunks are for t3's repo; skip them)" >&2
fi

# 3. the mod ----------------------------------------------------------------------------------------
# Real copies: Herdr doesn't load a mod's SVGs through a symlink. Helpers first, so main.js never loads without them.
dest="$app/mods/$mod"
staging="$dest/.t3-staging"
mkdir -p "$dest"
rm -rf "$staging"
mkdir "$staging"
for f in $helpers; do cp "$app/mods/t3-spaces/$f" "$staging/"; done
rm -rf "$dest/t3"
mv "$staging" "$dest/t3"
rsync -a --delete --exclude /t3/ --exclude jsconfig.json --exclude '*.d.ts' --exclude .DS_Store "$repo/mods/$mod/" "$dest/"
echo "$mod: copied to $dest"

# Shorter notifications: a copy of Herdr's toast that closes itself (SHOW_MS in its main.js).
toast_mod=short-toast
rsync -a --delete --exclude jsconfig.json --exclude '*.d.ts' --exclude .DS_Store "$repo/mods/$toast_mod/" "$app/mods/$toast_mod/"
echo "$toast_mod: copied to $app/mods/$toast_mod"

# Templates are this machine's own: created empty, never overwritten.
projects="$app/project-spaces/projects.json"
if [ ! -f "$projects" ]; then
  mkdir -p "$app/project-spaces"
  printf '{\n  "projects": []\n}\n' > "$projects"
  echo "projects: created $projects"
fi

# 4. layout block -----------------------------------------------------------------------------------
if jq -e '[.. | objects | select(.id? == "projects")] | length > 0' "$layout" >/dev/null; then
  echo "layout: Projects block already there"
elif jq -e '[.. | objects | select(.id? == "lists")] | length == 1' "$layout" >/dev/null; then
  tmp=$(mktemp "$app/layouts/.project-spaces.XXXXXX")
  jq '(.. | objects | select(.id? == "lists") | .children) |=
        ([{ id: "projects", type: "block", size: { px: 77 }, content: { mod: "project-spaces" } }] + .)' "$layout" > "$tmp"
  cat "$tmp" > "$layout"   # in place, keeping the file's mode
  rm -f "$tmp"
  echo "layout: added Projects above Spaces"
else
  echo "layout: no \"lists\" column in $layout (t3 changed its sidebar?); add the block by hand" >&2
  exit 1
fi

# The t3 layout shows notifications with short-toast (root "toast"; t3's update.sh drops it).
if [ "$(jq -r '.toast // ""' "$layout")" = "$toast_mod" ]; then
  echo "layout: toasts already use $toast_mod"
else
  tmp=$(mktemp "$app/layouts/.project-spaces.XXXXXX")
  jq --arg m "$toast_mod" '.toast = $m' "$layout" > "$tmp"
  cat "$tmp" > "$layout"
  rm -f "$tmp"
  echo "layout: toasts now use $toast_mod"
fi

# Setup notes for agents: the repo's herdr-notes.md becomes AGENTS.local.md (read beside Herdr's AGENTS.md).
notes="$app/AGENTS.local.md"
if [ -f "$notes" ] && ! cmp -s "$repo/herdr-notes.md" "$notes"; then
  backup="$notes.bak-$(date +%Y%m%d-%H%M%S)"
  cp "$notes" "$backup"
  echo "notes: AGENTS.local.md had changes not in herdr-notes.md; kept a copy at $backup" >&2
fi
cp "$repo/herdr-notes.md" "$notes"
echo "notes: installed as $notes"

# 5. check ------------------------------------------------------------------------------------------
herdr-app check "$dest"
herdr-app check "$app/mods/$toast_mod"
if $fresh; then
  herdr-app do layout.switch '{"name":"herdr-t3"}' >/dev/null 2>&1 && echo "switched to the t3 layout" || true
fi
$patch_ok || exit 1
echo "done"
