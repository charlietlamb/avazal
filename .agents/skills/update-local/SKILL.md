---
name: update-local
description: Pull main, rebuild the installed Avazal app and deploy main to production, or build a remote branch into Avazal Dev against production. Use for /update-local, "pull main and rebuild", "update my local app", "get the latest build so I can test", "/update-local from <branch>", "rebuild that branch again", or after a ship when the installed app needs the new code.
---

# Update the local app

A LaunchAgent (`com.avazal.main-watch`) already does this every five minutes: when `origin/main` moves it builds **Avazal** (pointed at `api.avazal.com`), deploys main to production and restarts Avazal in the background. Avazal Dev and the local API on 3008 are left alone unless Charlie asks for them. Reference: `docs/development/local-desktop.md`.

## Update now

```bash
cd ~/Documents/avazal/core
bun main:watch status
bun main:watch run
```

`run` does one pass in the foreground and exits at once if the agent is mid-pass; then wait and check `status` again. It never touches the main checkout: it builds in `~/Library/Caches/Avazal/main-watch/checkout`, so uncommitted edits and untracked drafts are safe.

One pass, skipping whatever is already current:

1. Fetch `origin/main` and move the watcher checkout to it.
2. `bun desktop:update avazal` from that checkout.
3. If production isn't on that commit, the server's runtime files changed since the deployed commit (`scripts/workspace-paths/list.mjs server`), and main has been quiet for 15 minutes (or a server change has waited an hour): start OrbStack if needed, typecheck and test the server and its packages (`turbo run typecheck test --filter=@avazal/server...`), back up what pending data-loss migrations drop (`infra/backup-data-loss.sh`, into `~/Documents/avazal/local-backups/prod-<migration>-<date>/`), then `infra/deploy-server.sh`. `bun main:watch deploy` skips the path and quiet checks to deploy main now.
4. If `~/Library/Caches/Avazal/main-watch/vercel-deploy-hook` exists and web paths (`list.mjs web`) changed since the last web deploy, the same quiet window applies, then it POSTs the hook so Vercel deploys web production.
5. Restart Avazal with `open -g`, unless it's the frontmost app; then it waits for a later pass.

Charlie's standing OK covers every deploy, data-loss migrations included once backed up.

Then update **Avazal Demo**, which runs from the main checkout rather than the watcher's:

```bash
bun run demo:update
```

It fast-forwards `~/Documents/avazal/core` to `origin/main` (uncommitted edits kept), rebuilds and reinstalls Avazal Demo, and restarts the demo stack and the app in the background if they were running. It skips, and says why, when Avazal Demo is in front, the checkout isn't on `main`, local `main` has unpushed commits, or uncommitted edits touch files the new commits change. The watcher never runs it, so a live demo is only restarted when Charlie asks for an update.

## When something fails

A failed build or deploy posts a macOS notification and is not retried until main moves. Read the reason with `bun main:watch logs 120`, fix it, then `bun main:watch retry`. Report rows backed up for any data-loss migration.

Other commands: `bun main:watch install` (re-create the agent, for example after changing the interval with `MAIN_WATCH_INTERVAL`) and `bun main:watch uninstall`.

## Avazal Dev

Plain `bun desktop:update` from the main checkout builds both apps and the local API; use it only when Charlie asks for Avazal Dev, and run `bun run db:migrate` first.

## Testing a branch

When Charlie names a branch ("update local from `<branch>`", "rebuild that branch again"), run from the main checkout:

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

If it does and main carries those changes, `bun main:watch run` first. Branch-only server changes can't go to production.

## Report

The commit Avazal runs, the commits pulled, the production revision, any migrations applied (with backup path and rows lost for data-loss ones) whether Avazal restarted or is waiting, and what `demo:update` did with Avazal Demo.
