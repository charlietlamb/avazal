# Agent setup prompt

Give this file to a coding agent running on the Docker host, from the Avazal source root. The agent follows the [self-host guide](README.md) and does the steps it can; the human does the rest.

## Rules

- Never print, cat, commit or paste `.env.self-host` or any secret value. Edit single settings in place and refer to them by name.
- Never run `docker compose ... down -v`, delete the Compose volume or delete the AWS stack.
- Never rerun `init.sh` to "reset" an existing file. It keeps an existing file on purpose.
- Stop and ask the human when a step needs a console, an account or a decision you cannot make.

## Steps

1. Check prerequisites: `docker compose version` (v2), `openssl version`, `aws --version` and `aws sts get-caller-identity` (credentials that can create KMS, S3, SQS, IAM and CloudFormation resources). Report anything missing.
2. Ask the human for:
   - the AWS region;
   - a local loopback preview, or the HTTPS web and API origins and who runs the TLS reverse proxy;
   - whether the Docker host is an EC2 instance that can use an instance profile, or needs an access key;
   - whether they want outgoing email (Resend), Typesafe judging or Anthropic drafts (see the optional settings in the guide).
3. Run `sh infra/self-host/init.sh`. Set `AWS_REGION`, and for a deployment `SITE_ORIGIN` and `API_ORIGIN`, in `.env.self-host`.
4. Run `sh infra/self-host/aws.sh`, adding `CREATE_ACCESS_KEY=true` when the host cannot use the instance profile. On EC2, ask the human to attach the `InstanceProfile` stack output to the host if you cannot, and make sure the instance metadata hop limit is at least 2 so containers can reach it.
5. Ask the human to create a separate Google Cloud project and its OAuth **Web application** client for sign-in, as the guide describes, with redirect URI `<SITE_ORIGIN>/api/auth/callback/google`. Have them uncomment and set `GOOGLE_SIGN_IN_CLIENT_ID` and `GOOGLE_SIGN_IN_CLIENT_SECRET` in `.env.self-host`. No Gmail credentials are needed to sign in. Set any optional keys they provided.
6. Start the stack and check it:

   ```sh
   docker compose --env-file .env.self-host -f infra/self-host/compose.yml up --build -d --wait
   curl --fail http://127.0.0.1:3003/healthz/deep
   ```

   On failure, read `docker compose --env-file .env.self-host -f infra/self-host/compose.yml logs api` and fix the cause; redact secrets from anything you quote.
7. For a deployment with HTTPS origins, set up Slack as the guide's **Connect Slack** section describes: prepare the manifest copy with the real hosts and without `settings.event_subscriptions`, have the human create the app from it, set the four `SLACK_*` values, rerun the start command, then have the human restore event subscriptions and verify the event URL. Ledger uses the same app. Skip this for a loopback preview.

## Hand back

Report to the human, with no secret values:

- the sign-in URL, `<SITE_ORIGIN>/w/chat`;
- the `healthz/deep` result;
- the CloudFormation stack name and region, and whether it uses the instance profile or an access key;
- which optional settings are set and which features are off without them;
- the steps still left for the human, such as the reverse proxy and TLS, Google consent screen and test users, Slack event verification and app approval, and backups.
