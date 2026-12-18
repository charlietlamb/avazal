# Avazal

Avazal is a workspace for Slack conversations and the work that comes out of them. Ledger helps you search what happened and find the evidence behind it.

## Use Avazal

[Sign in to hosted Avazal](https://www.avazal.com/w/chat) or [request hosted access](https://www.avazal.com/).

## Self-host

Start from a checkout or extract a source archive you received. An extracted archive needs no Git access. Install Docker with Compose v2, OpenSSL and the AWS CLI, then run this from the source directory:

```sh
sh infra/self-host/init.sh
```

Set your region and URLs in `.env.self-host`, provision AWS with `sh infra/self-host/aws.sh`, then add your Google OAuth client using the [self-host setup guide](infra/self-host/README.md), or hand [AGENT_SETUP.md](infra/self-host/AGENT_SETUP.md) to a coding agent. Then start the stack:

```sh
docker compose --env-file .env.self-host -f infra/self-host/compose.yml up --build -d --wait
```

Compose runs the database migrations before starting Avazal. Open [http://127.0.0.1:3005/w/chat](http://127.0.0.1:3005/w/chat) for a loopback preview, or your configured HTTPS web address on a server. Use **Continue with Google**, then follow the guide to connect Slack.

## Connect an MCP client

Read the [hosted MCP guide](https://docs.avazal.com/connect-mcp) ([source](apps/docs/connect-mcp.mdx)). On a self-hosted instance, use `/workspace/mcp` for Workspace or `/mcp` for Ledger on your own API host. Access is limited by the signed-in user's permissions and the scopes they grant.
