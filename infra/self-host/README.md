# Self-host Avazal

Use the Compose files from a checkout or an extracted source archive. You do not need an Avazal account, an Avazal secrets service, or access to the Git remote. The stack builds the web and API images from source and runs PostgreSQL locally. A coding agent can follow [AGENT_SETUP.md](AGENT_SETUP.md) to do this setup for you.

You fill in eight settings by hand: two Google OAuth values, four Slack app values and two origins. The scripts generate or provision everything else.

## Configure the instance

1. Run `sh infra/self-host/init.sh` from the source root. Keep the generated `.env.self-host` private; it contains your database password, session secret and Ledger cursor key. The script will not overwrite it.
2. For a local preview, keep the loopback URLs. This still uses real Google sign-in and your AWS resources. For a deployment, set `SITE_ORIGIN` and `API_ORIGIN` to two HTTPS origins, such as `https://app.example.com` and `https://api.example.com` (no trailing slashes). Terminate TLS in a reverse proxy: forward the web host to `127.0.0.1:3005` and the API host to `127.0.0.1:3003`, preserving the original host and scheme. Do not publish PostgreSQL or the Compose ports directly. Allow streaming responses on the API host.
3. Set `AWS_REGION`, then provision the AWS resources with your AWS CLI credentials:

   ```sh
   sh infra/self-host/aws.sh
   ```

   This deploys the [CloudFormation template](aws.yml) as the `avazal-self-host` stack (override with `STACK_NAME`) and writes its outputs into `.env.self-host`, leaving your other settings alone. The stack creates a KMS data key, a private attachments bucket that accepts browser uploads from `SITE_ORIGIN`, the FIFO mail queue and three standard queues (each with a 60-second visibility timeout and a dead-letter queue), and a least-privilege policy for exactly those resources. Attach the stack's instance profile to an EC2 Docker host, or run with `CREATE_ACCESS_KEY=true` to create an IAM user whose access key is written to the file instead; that secret is also visible in the stack outputs. Rerun the script after changing `SITE_ORIGIN`. Deleting the stack keeps the key and bucket.
4. Create a separate Google Cloud project for sign-in. In Google Auth Platform, configure **Branding** and choose an [Audience](https://support.google.com/cloud/answer/15549945) appropriate to your instance (for public sign-in, **External** and **In production**). Under **Data Access**, configure only `openid`, `email` and `profile` (Google may display the latter two as `userinfo.email` and `userinfo.profile`). Do not enable the Gmail API or add Gmail scopes to this project. Complete any branding or domain verification Google requires.
5. In that project, create a Google OAuth **Web application** client. Register `<SITE_ORIGIN>/api/auth/callback/google` as its authorized redirect URI (for the default loopback preview, `http://127.0.0.1:3005/api/auth/callback/google`). Uncomment and set both `GOOGLE_SIGN_IN_CLIENT_ID` and `GOOGLE_SIGN_IN_CLIENT_SECRET` in `.env.self-host`.

Gmail is not needed for sign-in. If you use the optional Gmail integration, keep its existing project and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to that project's credentials. For older deployments, sign-in can still use the existing pair if **neither** dedicated sign-in variable is set. Setting only one or leaving either blank is a configuration error.

Optional settings:

| Setting | Effect when set |
| --- | --- |
| `RESEND_API_KEY`, `EMAIL_FROM` | Outgoing product email through Resend from a verified sender |
| `TYPESAFE_API_KEY` | [Typesafe](https://typesafe.ai) judging, which powers message classification, ambient AI and Ledger's asks, links, Inbox and semantic triggers. Without it these features do not work. |
| `ANTHROPIC_API_KEY` | Claude for reply drafts, meeting scheduling, follow-up tracking and trigger descriptions. Without it these features do not work. |

## Start and sign in

```sh
docker compose --env-file .env.self-host -f infra/self-host/compose.yml up --build -d --wait
curl --fail http://127.0.0.1:3003/healthz/deep
```

Open `<SITE_ORIGIN>/w/chat` and continue with Google. On a fresh database, a new user who signs up owns the workspace created for them. The first sign-in does not claim the whole instance. Hosted access approval does not apply. Anyone eligible under your Google OAuth app and network settings can sign up for their own workspace. Once you connect Slack, eligible members of that Slack workspace can also sign in with Slack and join the linked workspace. For a private instance, restrict network access and configure Google consent before inviting users. Password and demo sign-in are disabled.

## Connect Slack

1. Customize a copy of the [Slack manifest template](slack-manifest.yml): replace the app name, set the OAuth redirect hosts to your web host, and set the event and interactivity hosts to your API host. Create the Slack app from this copy with the `settings.event_subscriptions` block temporarily removed so Slack does not try to verify the event URL before you have a signing secret.
2. Set `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_SIGNING_SECRET` and `SLACK_APP_ID` from the Slack app settings. Re-run the Compose start command, then restore the event subscriptions in the Slack app's manifest and verify the event URL under **Event Subscriptions**. Slack must be able to reach `<API_ORIGIN>/webhooks/slack/events` and `<API_ORIGIN>/webhooks/slack/interactivity` over HTTPS; a loopback preview cannot receive Slack callbacks.
3. In Avazal, choose **Connect Slack** and authorize access to your Slack workspace. If Slack restricts app installation, a Slack workspace admin must approve it. Slack link previews for custom self-hosted domains are not supported.

Ledger uses the same Slack app as a source: connect Slack from Ledger's **Sources** page. To use a separate app for Ledger, set `LEDGER_SLACK_CLIENT_ID`, `LEDGER_SLACK_CLIENT_SECRET` and `LEDGER_SLACK_SIGNING_SECRET`. This stack does not provision the optional Ledger agent runtime.

## Backups and updates

PostgreSQL data lives in a named Compose volume. Restarting or recreating containers does not erase it; `down -v` does. Back up PostgreSQL, the S3 data and the environment file, and keep the KMS key available to decrypt restored data. To update, take a backup, replace your source with the newer version, then rerun the start command with the same environment file and Compose project name. The migrations run before the new API starts.

The bundled PostgreSQL bootstrap role is privileged. Keep the database on the private Compose network. To change its password after initialization, change the role's password in PostgreSQL and update `POSTGRES_PASSWORD` together before recreating the application containers; editing the environment file alone does not update an existing database.
