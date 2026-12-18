# Self-host Avazal

Use the Compose files from a checkout or an extracted source archive. You do not need an Avazal account, an Avazal secrets service, or access to the Git remote. The stack builds the web and API images from source and runs PostgreSQL locally.

## Configure the instance

1. Run `sh infra/self-host/init.sh` from the source root. Keep the generated `.env.self-host` private; it contains your database password, session secret and Ledger cursor key. The script will not overwrite it.
2. For a local preview, keep the loopback URLs. This still uses real Google sign-in and your AWS resources. For a deployment, set `SITE_ORIGIN` and `API_ORIGIN` to two HTTPS origins, such as `https://app.example.com` and `https://api.example.com` (no trailing slashes). Terminate TLS in a reverse proxy: forward the web host to `127.0.0.1:3005` and the API host to `127.0.0.1:3003`, preserving the original host and scheme. Do not publish PostgreSQL or the Compose ports directly. Allow streaming responses on the API host.
3. Create a Google OAuth **Web application** client. Register `<SITE_ORIGIN>/api/auth/callback/google` as the authorized redirect URI and allow the `openid`, `email` and `profile` scopes. For a preview, use `http://127.0.0.1:3005/api/auth/callback/google` and add your account as a Google test user if the consent screen is in testing mode. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
4. In your own AWS account, choose a region and provision the resources below. Use a dedicated credential restricted to those resources. Prefer an IAM role or short-lived credentials where your Docker host supports them; fill in the AWS credential fields only if you need to pass credentials explicitly.

| Setting | Resource |
| --- | --- |
| `AWS_REGION` | Region where the resources are provisioned |
| `DATA_KMS_KEY_ID` | Symmetric KMS key; allow the runtime to generate data keys and decrypt with it |
| `ATTACHMENTS_BUCKET` | Private S3 bucket for attachments and document content; allow object reads, writes, deletes and bucket listing. For browser uploads, allow `PUT` from `SITE_ORIGIN` in bucket CORS. |
| `MAIL_QUEUE_URL` | SQS FIFO queue for sync |
| `AI_QUEUE_URL`, `AI_BACKFILL_QUEUE_URL`, `OUTBOX_QUEUE_URL` | Three standard SQS queues |

Use a 60-second visibility timeout and a matching dead-letter queue for each queue. Grant the runtime the permissions to send, receive, delete and change message visibility on the application queues. Configure Resend and a verified sender if you need outgoing product email; other integrations require their own credentials.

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

To also use Slack as a Ledger source, set the same app credentials in `LEDGER_SLACK_CLIENT_ID`, `LEDGER_SLACK_CLIENT_SECRET` and `LEDGER_SLACK_SIGNING_SECRET`. Keep the `<SITE_ORIGIN>/api/ledger/slack/callback` redirect in the manifest, restart the stack and connect Slack from Ledger’s **Sources** page. This stack does not provision the optional Ledger agent runtime.

## Backups and updates

PostgreSQL data lives in a named Compose volume. Restarting or recreating containers does not erase it; `down -v` does. Back up PostgreSQL, the S3 data and the environment file, and keep the KMS key available to decrypt restored data. To update, take a backup, replace your source with the newer version, then rerun the start command with the same environment file and Compose project name. The migrations run before the new API starts.

The bundled PostgreSQL bootstrap role is privileged. Keep the database on the private Compose network. To change its password after initialization, change the role's password in PostgreSQL and update `POSTGRES_PASSWORD` together before recreating the application containers; editing the environment file alone does not update an existing database.
