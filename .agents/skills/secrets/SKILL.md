---
name: secrets
description: Read, list or inject Avazal secrets with the Infisical CLI. Use whenever a task needs an API key, token, database URL or other credential, when a variable is "missing", or before asking the user for a secret. Always pass --recursive, because most secrets live in nested folders.
---

# Secrets

Every Avazal secret lives in Infisical. Never ask the user for a secret, hardcode one, or go looking in `.env` files, shell history or other repos. Get it from Infisical.

The project is in `.infisical.json` at the repository root (`workspaceId`, default environment `dev`). Run commands from the repository root so the CLI picks it up. Environments are `dev`, `staging` and `prod`; use `dev` unless the task is about another one.

## Always use `--recursive`

Most secrets are not at the root `/`. They sit in nested folders such as `/app`, `/deploy`, `/agents`, `/e2e`, `/aws` and `/anthropic`. Without `--recursive` the CLI only reads the one folder named by `--path` (default `/`), so a secret looks missing when it is just one folder down. Pass `--recursive` on every command that supports it.

```sh
# list every secret name in dev, across all folders
infisical secrets --env=dev --path=/ --recursive --silent

# read one secret wherever it lives
infisical secrets get ANTHROPIC_API_KEY --env=dev --path=/ --recursive --plain --silent

# run a command with every secret injected as environment variables
infisical run --env=dev --path=/ --recursive --silent -- bun run dev
```

`infisical export` has no `--recursive` flag and only reads one folder. Prefer `infisical run --recursive` to inject secrets. When you do need a file, export each folder with `--path`.

## Auth

Locally, `infisical login` signs in as the user. In cloud agent sessions use the machine identity in `INFISICAL_E2E_CLIENT_ID`, `INFISICAL_E2E_CLIENT_SECRET` and `INFISICAL_E2E_PROJECT_ID`:

```sh
export INFISICAL_TOKEN="$(infisical login --method=universal-auth \
  --client-id="$INFISICAL_E2E_CLIENT_ID" --client-secret="$INFISICAL_E2E_CLIENT_SECRET" \
  --silent --plain)"
infisical secrets --env=dev --path=/ --recursive --projectId="$INFISICAL_E2E_PROJECT_ID" --silent
```

With a token, pass `--projectId` because `.infisical.json` is only read for user logins. If the CLI is missing, install it from the [Infisical CLI docs](https://infisical.com/docs/cli/overview). For the e2e tiers, follow [cloud-e2e](../../../.claude/skills/cloud-e2e/SKILL.md), whose `scripts/cloud/secrets.ts` already reads its folder.

## Rules

- Never print secret values into chat, logs, commits, PR descriptions or screenshots. List names, check presence with `test -n "${NAME:-}"`, and pipe values straight into the command that needs them.
- Read before you write. Only `secrets set` or create folders when the task asks for it, and put new secrets in the folder that matches their use, not in `/`.
- If a secret is truly absent after a recursive search of the right environment, say which name, environment and command you ran, then ask the user to add it.
