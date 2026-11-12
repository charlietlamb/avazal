---
name: update-local
description: Pull main and rebuild the installed Avazal and Avazal Dev apps for local testing, or build a remote branch into Avazal Dev against production. Use for /update-local, "pull main and rebuild", "update my local app", "get the latest build so I can test", "/update-local from <branch>", "rebuild that branch again", or after a ship when the installed apps need the new code.
---

# Update the local apps

Runs the whole sequence without check-in questions. Reference for the build itself: `docs/development/local-desktop.md`.

## Preflight

Run everything from the main checkout, `~/Documents/avazal/core`, never a worktree. Containers are shared, and worktree compose runs wipe the dev KMS key.

```bash
cd ~/Documents/avazal/core
git branch --show-current
git status --porcelain --untracked-files=no
docker ps --filter name=avazal-postgres --format '{{.Status}}'
```

Stop and report if the branch is not `main`. Tracked changes are fine when `git pull --ff-only` still succeeds; stop and report only if they block it. Don't stash, switch branches or discard anything. If Postgres is down, run `bun run db:up` here.

## Update

Run in order and stop at the first failure. Use the background for `desktop:update`; a cold build takes about a minute and an incremental one a few seconds.

```bash
git pull --ff-only origin main
bun install
bun run db:migrate
bun desktop:update
```

`db:migrate` is not optional: the dev server does not migrate on boot, so skipping it 500s on new columns.

## Testing a branch

When Charlie names a branch ("update local from `<branch>`", "rebuild that branch again"), skip the Update steps and run, from the main checkout:

```bash
bun desktop:branch <branch>
bun desktop:branch
```

The first form switches to a branch; the bare form pulls the last branch picked and rebuilds. It builds in `~/Library/Caches/Avazal/branch-app/checkout`, installs only **Avazal Dev** pointed at production (`api.avazal.com`), and restarts it in the background with its session kept. Avazal itself stays on its last `desktop:update` build. Renderer-only changes (`apps/web`, `packages/ui`, `docs`) take a fast path; anything else repackages. If macOS rejects the fast swap, delete `~/Library/Caches/Avazal/branch-app/built` and rerun.

The branch runs against the deployed API. Before building, check whether it changes the server beyond production:

```bash
curl -s https://api.avazal.com/healthz/deep
git fetch -q origin
git diff --name-only <production revision>...origin/<branch> -- apps/server packages ':!packages/ui'
```

If it does, say so, and deploy main first when main carries those changes. Branch-only server changes need the branch merged or a local server, not a production deploy from the branch.

`bun desktop:update` puts Avazal Dev back on the local API. Report the branch commit installed and whether production needed a deploy.

## Relaunch

`desktop:update` leaves running apps on the old build; `desktop:branch` restarts Avazal Dev itself. Restart whichever installed apps are running, in the background so focus stays put. Matching the full path leaves `apps/desktop/.dev-app` alone.

```bash
restart() {
  local binary="/Applications/$1.app/Contents/MacOS/$1"
  pgrep -qf "^$binary" || return 0
  pkill -TERM -f "^$binary"
  while pgrep -qf "^$binary"; do sleep 0.5; done
  open -g "/Applications/$1.app"
}
restart "Avazal Dev"
restart "Avazal"
```

Never `open` without `-g`, and never activate or focus either app.

## Verify

```bash
curl -f http://127.0.0.1:3008/healthz/deep
git log -1 --format='%h %s'
```

Report the commit now installed, the commits pulled, any migrations applied and which apps restarted.

Avazal Dev uses the stable API on 3008, which has the worker and Slack socket mode off, and the web app on 3005. Say so in the report if the dev worker or port 3005 is not running, since mail and Slack sync or OAuth won't work until they are.
