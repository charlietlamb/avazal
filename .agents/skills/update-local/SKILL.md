---
name: update-local
description: Pull main, rebuild the installed Avazal app and deploy main to production, or build a remote branch into Avazal Dev against production. Use for /update-local, "pull main and rebuild", "update my local app", "get the latest build so I can test", "/update-local from <branch>", "rebuild that branch again", or after a ship when the installed app needs the new code.
---

# Update the local app

Runs the whole sequence without check-in questions. Reference for the build itself: `docs/development/local-desktop.md`.

By default this updates **Avazal** only (pointed at `api.avazal.com`) and always deploys main to production. Avazal Dev and the local API on 3008 are left alone unless Charlie asks for them.

## Preflight

Run everything from the main checkout, `~/Documents/avazal/core`, never a worktree.

```bash
cd ~/Documents/avazal/core
git branch --show-current
git status --porcelain --untracked-files=no
```

Stop and report if the branch is not `main`. Tracked changes are fine when `git pull --ff-only` still succeeds. Don't stash, switch branches or discard anything. If the pull is blocked by an untracked file that main now adds (usually a plan draft in `docs/plans`), move it to `~/Documents/avazal/local-backups/<name>.local-draft.md`, pull again and say where it went.

## Update

Run in order and stop at the first failure.

```bash
git pull --ff-only origin main
bun install
bun desktop:update avazal
```

`desktop:update avazal` builds and installs only Avazal. Plain `bun desktop:update` builds both apps and the local API; use it only when Charlie asks for Avazal Dev, and run `bun run db:migrate` first.

## Deploy

Always deploy main to production; Charlie's standing OK covers it, including data-loss migrations once backed up. Skip only when `/healthz/deep` already reports the main commit.

```bash
curl -s https://api.avazal.com/healthz/deep
cd ~/Documents/avazal/core-land-155
git fetch -q origin && git checkout -q --detach origin/main
bun install
bun run typecheck
(cd apps/server && bun run test)
(cd packages/agents && bun run test)
```

Use `bun run test`, never plain `bun test` (it runs integration tests and hangs). Stop if typecheck or tests fail. Then:

```bash
perl -e 'alarm 30; exec @ARGV' sh -c 'aws ecr get-login-password --region us-east-2 | docker login --username AWS --password-stdin 758193219257.dkr.ecr.us-east-2.amazonaws.com'
bash infra/deploy-server.sh
```

The deploy runs pending migrations against production. If a new migration is listed in `packages/db/drizzle/data-loss.json`, back up what it drops first with `psql "$URL" -c "\copy (select * from public.<table>) to '<file>.csv' csv header"` per dropped table and `select id, <column> from public.<table>` per dropped column, into `~/Documents/avazal/local-backups/prod-<migration>-<date>/`. Qualify tables with `public.`: the pooler connection has an empty search_path. Local `pg_dump` is too old for the Postgres 18 server. The connection string is in Secrets Manager `avazal/server/core/DATABASE_URL`; never print it. Report row counts lost.

## Testing a branch

When Charlie names a branch ("update local from `<branch>`", "rebuild that branch again"), skip Update and run, from the main checkout:

```bash
bun desktop:branch <branch>
bun desktop:branch
```

The first form switches to a branch; the bare form pulls the last branch picked and rebuilds. It installs only **Avazal Dev** pointed at production and restarts it in the background. If macOS rejects the fast swap, delete `~/Library/Caches/Avazal/branch-app/built` and rerun.

The branch runs against the deployed API. Check whether it changes the server beyond production:

```bash
git fetch -q origin
git diff --name-only <production revision>...origin/<branch> -- apps/server packages ':!packages/ui'
```

If it does, deploy main first when main carries those changes. Branch-only server changes can't go to production.

## Relaunch

`desktop:update` leaves a running app on the old build. Restart it in the background so focus stays put.

```bash
binary=/Applications/Avazal.app/Contents/MacOS/Avazal
if pgrep -qf "^$binary"; then
  pkill -TERM -f "^$binary"
  while pgrep -qf "^$binary"; do sleep 0.5; done
  open -g /Applications/Avazal.app
fi
```

For Avazal Dev, swap in `/Applications/Avazal Dev.app/Contents/MacOS/Avazal Dev`. Don't write this as a function taking positional parameters: skill arguments substitute into them.

Never `open` without `-g`, and never activate or focus the app.

## Report

The commit installed, the commits pulled, the production revision after deploy, any migrations applied (with backup path and rows lost for data-loss ones) and whether Avazal restarted.
