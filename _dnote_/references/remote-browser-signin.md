# Herdr remote machines whose ssh needs a browser sign-in

How to add a Herdr remote machine (`hc machine add <host>`) when reaching it over ssh needs a
browser sign-in first: a cloud tunnel (GCP IAP, AWS SSM, Azure Bastion), Teleport, Cloudflare
Access, a short-lived ssh certificate. The pattern is an ssh `ProxyCommand` helper that signs
in when needed and then becomes the tunnel. The helper is per machine and lives outside this
repo and out of dnote, because it names hosts, accounts and cloud projects (ground rule
`no-machine-specifics`). To find the one a host uses, read its `ProxyCommand` line in `~/.ssh/config`.

## How Herdr uses ssh

herdr-core connects to a remote machine roughly like this:

```
ssh -S <control socket> -o ControlMaster=no -o BatchMode=yes -o ConnectTimeout=10 \
    -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -T <host> sh -c '... herdr-core connect'
```

- It reads `~/.ssh/config`, so any `ProxyCommand` there runs on **every** connection attempt.
- It **retries by itself**, unattended, whenever the link drops (sleep, a network change). An
  overnight sleep means many attempts while nobody is at the screen.
- `BatchMode=yes`: ssh never prompts. stderr is a pipe, not a terminal.
- `ConnectTimeout=10`: ssh gives up after about 10 s and kills the ProxyCommand. Anything the
  helper started (a browser sign-in) is orphaned to launchd and **keeps running**.
- `hc machine login <name>` is for password or code prompts, not browser sign-ins.

## What goes wrong with a naive helper

A naive helper ("token expired? run the login command, then tunnel") opens one browser tab per
retry. Each of those login processes waits forever for a sign-in that never comes. Incident:
99 orphaned sign-in processes and about 50 browser tabs after one night (see the log).

## Guards the helper needs

| Guard | Why |
|---|---|
| One sign-in at a time: a lock dir holding its pid, treated as stale if that pid is dead | Retries arrive while a sign-in is open |
| Time out the sign-in (about 10 min) | Otherwise an unanswered login waits forever |
| No terminal on stderr (`[ ! -t 2 ]`, a background retry): start the sign-in detached (`nohup … &`) and fail this attempt | ssh's 10 s timeout would kill a sign-in run in the foreground; the next retry connects |
| Background retries open the browser at most once per N hours (a marker file's mtime) | A sign-in that nobody answers would otherwise reopen every retry |
| Terminal on stderr (you ran `ssh` yourself): sign in in the foreground, then tunnel; no throttle | A person is waiting and wants it now |
| Before the final `exec`, keep everything off stdin/stdout (`</dev/null`, `>&2`) | stdin/stdout are ssh's byte stream to the remote machine |

## Template

```bash
#!/bin/bash
# ssh ProxyCommand: sign in through the browser if needed, then become the tunnel.
# ~/.ssh/config:   Host my-box
#                      ProxyCommand ~/.local/bin/my-box-proxy %h %p
set -u
host=$1 port=$2
token_ok() { my-cli auth status </dev/null >/dev/null 2>&1; }       # fill in
signin()   { /opt/homebrew/bin/gtimeout 600 my-cli auth login </dev/null >&2; }   # fill in
tunnel()   { exec my-cli tunnel "$host" "$port"; }                   # fill in: reads stdin, writes stdout

state=$HOME/.cache/my-box-proxy lock=$HOME/.cache/my-box-proxy/login.lock
last=$HOME/.cache/my-box-proxy/last-background-login EVERY=21600
alive() { local p; p=$(cat "$lock/pid" 2>/dev/null); [ -n "$p" ] && kill -0 "$p" 2>/dev/null; }
take_lock() {
  mkdir -p "$state"
  mkdir "$lock" 2>/dev/null || { alive && return 1; rm -rf "$lock"; mkdir "$lock" 2>/dev/null || return 1; }
  echo $$ >"$lock/pid"; trap 'rm -rf "$lock"' EXIT; trap 'exit 1' HUP INT TERM
}

if [ "$host" = "--signin" ]; then take_lock || exit 0; signin; exit; fi   # detached mode

if ! token_ok; then
  if [ -t 2 ]; then                                    # a person ran ssh: sign in, then connect
    take_lock || { echo "sign-in already open in your browser" >&2; exit 1; }
    signin || exit 1; rm -rf "$lock"; trap - EXIT HUP INT TERM
  else                                                 # background retry: at most one tab
    alive && exit 1
    [ -f "$last" ] && [ $(( $(date +%s) - $(/usr/bin/stat -f %m "$last") )) -lt $EVERY ] && exit 1
    mkdir -p "$state"; touch "$last"
    nohup "$0" --signin </dev/null >>"$state/signin.log" 2>&1 &
    exit 1
  fi
fi
tunnel
```

## macOS gotchas

- With GNU coreutils first on PATH, `stat -f %m` is the GNU form and fails. Call `/usr/bin/stat`.
- macOS has no `timeout`. Use Homebrew's `gtimeout` by absolute path, since Herdr's PATH may not
  include Homebrew.
- `osascript -e 'display notification "…" with title "…"'` gives a visible prompt without a
  terminal.

## Checking it

- Stuck sign-ins: `pgrep -fl "auth login"` should show at most one.
- Test without touching the real login: copy the helper, point its CLI at a fake one whose
  token check always fails and whose login just sleeps, set `XDG_CACHE_HOME` to a temp dir,
  then run several `ssh -F /dev/null -o BatchMode=yes -o ConnectTimeout=3 -o ProxyCommand="<copy> x %p" x true`.
  Expect one sign-in, then "already open", then the throttle message.
- `hc machine ls` shows `state: connected` once the next retry gets through.
