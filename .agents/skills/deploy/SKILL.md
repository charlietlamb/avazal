---
name: deploy
description: Deploy the Avazal server and web app to production straight from a checkout, reading credentials from Infisical and calling AWS and Vercel directly instead of GitHub Actions. Use for /deploy, "deploy main", "ship the server", "redeploy web", "push this to prod", or when a deploy workflow is stuck or failing.
---

# Deploy

Deploy from the agent's own checkout with secrets from Infisical and the AWS and Vercel APIs. Do not use GitHub Actions: never `gh workflow run deploy-server.yml` or `deploy-web.yml`, re-run a deploy job, or bump `apps/web/package.json` to trigger one. The workflows stay in the repo as a fallback only Charlie starts.

Desktop releases are `/update`, not this skill.

## Before you start

1. Deploy `origin/main` from a clean tree: `git fetch origin main && git switch --detach origin/main && git status --porcelain` must be empty. `infra/deploy-server.sh` tags the image with `HEAD` and refuses a dirty tree.
2. Sign in to Infisical and check every secret exists, following [secrets](../secrets/SKILL.md). Always pass `--recursive`; deploy credentials sit in nested folders such as `/deploy`, `/aws` and `/app`.

   ```sh
   infisical secrets --env=prod --path=/ --recursive --silent | grep -E 'AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|VERCEL_TOKEN|DATABASE_URL|LEDGER_MIGRATOR_DATABASE_URL'
   ```

   If one is missing after a recursive search of `prod`, name it and ask Charlie to add it to Infisical. Never fall back to Actions, repo secrets or another account.
3. Inject secrets with `infisical run --env=prod --path=/ --recursive --silent -- <command>` so values never touch the shell history, a file or the chat. With a machine identity token, add `--projectId="$INFISICAL_E2E_PROJECT_ID"` (or the `workspaceId` in `.infisical.json`).
4. Check the AWS account before touching anything: `infisical run … -- aws sts get-caller-identity`.

## Server

`infra/deploy-server.sh` builds and pushes the image to ECR, runs the workspace and ledger migrations, rolls App Runner, waits for `/healthz/deep` to report the new revision and rolls back on failure. Outside Actions it reads `DATABASE_URL`, `LEDGER_MIGRATOR_DATABASE_URL` and `LEDGER_AGENT_DATABASE_URL` through the Infisical CLI itself.

```sh
infisical run --env=prod --path=/ --recursive --silent -- bash infra/deploy-server.sh
infisical run --env=prod --path=/ --recursive --silent -- bash infra/alarms.sh
```

It needs Docker for the `linux/amd64` build. In a cloud sandbox where `docker info` fails, reprovision onto the Docker runtime first. If the image for that commit is already in ECR, `SKIP_BUILD=1 REVISION=<sha>` skips the build. If pending migrations drop data, back up first with `infra/backup-data-loss.sh`. Leave `ROLLBACK_ON_FAILURE` on.

## Web

Deploy the server first when the web change needs new API routes. Then build locally and upload the prebuilt output to both Vercel projects, `avazal` and `avazal-demo`:

```sh
for project in avazal avazal-demo; do
  rm -rf .vercel
  infisical run --env=prod --path=/ --recursive --silent -- bash -c '
    set -euo pipefail
    vercel() { npx --yes vercel@68.6.0 "$@" --token="$VERCEL_TOKEN" --scope=charlietlambs-projects; }
    vercel link --yes --project="$0"
    vercel pull --yes --environment=production
    NITRO_PRESET=vercel NODE_OPTIONS=--max-old-space-size=6144 vercel build --prod
    test -s .vercel/output/functions/__server.func/index.mjs
    jq -e "any(.routes[]; .src == \"/(.*)\" and .dest == \"/__server\")" .vercel/output/config.json >/dev/null
    vercel deploy --prebuilt --prod --archive=tgz
  ' "$project"
done
```

Stop if either check fails: the build is missing the SSR function or catch-all route and would serve a broken site.

## Verify

```sh
curl -fsS https://api.avazal.com/healthz/deep | jq '{ok, revision, ledger: .ledger.revision}'
curl -fsSIL -o /dev/null -w '%{http_code}\n' https://www.avazal.com
```

`revision` and `ledger.revision` must equal the deployed commit, and web must answer 200.

## Report

The commit and its subject, what was deployed (server, web or both), migrations applied (and the backup path for data-loss ones), the health check revision, and the Vercel deployment URLs. If anything rolled back, say so and give the reason from the script's output.
