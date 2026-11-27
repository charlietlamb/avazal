---
name: update-local
description: Pull main, rebuild Avazal Dev from main and deploy main to production, build a remote branch into Avazal Dev against production, or reinstall the released Avazal. Use for /update-local, "pull main and rebuild", "update my local app", "get the latest build so I can test", "/update-local from <branch>", "rebuild that branch again", or after a ship when the installed app needs the new code.
---

# Update the local app

Charlie runs two apps. **Avazal** is the published release from `downloads.avazal.com`; it updates itself through the same feed as every user and is never built locally. **Avazal Dev** is every local build: main, a branch, or the local API.

A LaunchAgent (`com.avazal.main-watch`) checks every five minutes: when `origin/main` moves it builds **Avazal Dev** from main (pointed at `api.avazal.com`), deploys main to production and restarts Avazal Dev in the background if it's running. The local API on 3008 is left alone unless Charlie asks for it. Reference: `docs/development/local-desktop.md`.

## Update now

```bash
cd ~/Documents/avazal/core
bun main:watch status
bun main:watch run
```

`run` does one pass in the foreground and exits at once if the agent is mid-pass; then wait and check `status` again. It never touches the main checkout: it builds in `~/Library/Caches/Avazal/main-watch/checkout`, so uncommitted edits and untracked drafts are safe.

One pass, skipping whatever is already current:

1. Fetch `origin/main` and move the watcher checkout to it.
2. Unless `bun desktop:branch` has Avazal Dev on another branch, `bun desktop:update` from that checkout with `AVAZAL_API_URL`/`AVAZAL_WEB_URL` set to production.
3. If production isn't on that commit: start OrbStack if needed, typecheck, `bun run test` in `apps/server` and `packages/agents`, back up what pending data-loss migrations drop (`infra/backup-data-loss.sh`, into `~/Documents/avazal/local-backups/prod-<migration>-<date>/`), then `infra/deploy-server.sh`.
4. Restart Avazal Dev with `open -g` if it's running, unless it's the frontmost app; then it waits for a later pass.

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

Plain `bun desktop:update` from the main checkout builds Avazal Dev against the local API; use it only when Charlie asks for the local API, and run `bun run db:migrate` first. The next main push puts Avazal Dev back on main.

## Avazal (release)

`bun desktop:install-release` reinstalls Avazal from the published DMG. Use it when Avazal is missing, stuck on an old version, or to reproduce a fresh user install. It refuses while Avazal is in front. New releases reach Avazal through `/update`, not this skill.

## Testing a branch

When Charlie names a branch ("update local from `<branch>`", "rebuild that branch again"), run from the main checkout:

```bash
bun desktop:branch <branch>
bun desktop:branch
```

The first form switches to a branch; the bare form pulls the last branch picked and rebuilds. It installs only **Avazal Dev** pointed at production and restarts it in the background. While a branch other than `main` is picked, the watcher stops rebuilding Avazal Dev; `bun desktop:branch main` follows main again. If macOS rejects the fast swap, delete `~/Library/Caches/Avazal/branch-app/built` and rerun.

The branch runs against the deployed API. Check whether it changes the server beyond production:

```bash
git fetch -q origin
git diff --name-only <production revision>...origin/<branch> -- apps/server packages ':!packages/ui'
```

If it does and main carries those changes, `bun main:watch run` first. Branch-only server changes can't go to production.

## Report

The commit Avazal Dev runs, the commits pulled, the production revision, any migrations applied (with backup path and rows lost for data-loss ones), whether Avazal Dev restarted or is waiting, and what `demo:update` did with Avazal Demo.
