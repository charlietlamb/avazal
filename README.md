# Avazal

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-charlietlamb-avazal-bafa3dde/badge.svg)](https://www.tensorblock.co/mcp/servers/github-charlietlamb-avazal-bafa3dde)

Avazal is a self-hostable Slack client for macOS and the web. Read conversations across workspaces, turn messages into tasks, and use Ledger to trace decisions back to the original discussion.

[Open in browser](https://www.avazal.com/w/chat) · [Download for Apple Silicon](https://downloads.avazal.com/mac/Avazal-arm64.dmg) · [Download for Intel Macs](https://downloads.avazal.com/mac/Avazal-x64.dmg) · [Explore Ledger with sample data](https://demo.avazal.com/)

![Avazal workspace demo showing a design discussion, an image and a thread in a Slack channel](.github/images/workspace.webp)

Sign in with Google and connect Slack to start chatting. Gmail access is optional. To import older messages, an Avazal owner or admin can choose channels in [Slack import settings](https://www.avazal.com/w/settings/slack-import).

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

Use Workspace to work with messages, tasks and documents, or Ledger to search the activity log for supporting evidence.

Read the [hosted MCP guide](https://docs.avazal.com/connect-mcp) ([source](apps/docs/connect-mcp.mdx)). On a self-hosted instance, use `/workspace/mcp` for Workspace or `/mcp` for Ledger on your own API host. Access is limited by the signed-in user's permissions and the scopes they grant.
