# Slack production deploys

Teams that swap infra into production from a Slack bot see the deploy there first: the bot posts "deploying X to production", then edits that post or replies in its thread with progress and the result. The Slack source turns those posts into production-deploy facts on the chain the deploy ships.

Code: `packages/ledger/src/sources/slack/mapping/deploy-mapping.ts`. The keyword lists live at the top of that file and nowhere else.

## Event shape

Every Slack message is still captured as `slack.message.posted` (or `slack.message.edited`). When a post is a production deploy, the same mapping appends one more event beside it:

| Field | Value |
| --- | --- |
| `type` | `slack.deployment.started`, `slack.deployment.succeeded` or `slack.deployment.failed` |
| `subject` | `slack-deploy:<channel id>:<thread root ts>`, the same for the root, its edits and its replies |
| `title` | `Deploying to production`, `Deployed to production` or `Production deploy failed` |
| `refs` | `{ to: "github:<owner>/<repo>/pull/<n>", rel: "ships" }` or `{ to: "github:<owner>/<repo>/commit/<40-hex sha>", rel: "ships" }`, one per GitHub link in the text, asserted tier |
| `data.state` | `started`, `succeeded` or `failed` |
| `data.environment` | always `production` |
| `data.repo` | `owner/repo` of the first GitHub link, when there is one |
| `data.sha` | a back-ticked or linked commit sha in the text, when there is one |
| `actor`, `text`, `url`, other `data` | the Slack message's own, so the fact shows the bot and its permalink |

The logical key is the message key plus `:deploy` (or `:edit:<ts>:deploy` for an edit), so a deleted Slack message erases its deploy fact too.

Chains: the `ships` ref attaches the deploy subject to the chain of the PR or commit it names (as `touches`, like `github.deployment.*`). `slack.deployment.succeeded` puts the chain at `shipped` and `slack.deployment.failed` at `deploy_failed`, through the same lists as GitHub deployments (`DEPLOYED` and `DEPLOY_FAILED` in `store/work-headline-repository.ts`). Because the root's edits and replies share its subject, a later reply that states the result joins the same chain even without a link.

Display: the Log and the chain timeline fold every event with one `slack-deploy:` subject into a single row showing the latest state, the way they fold a commit's check runs.

Triggers: a "Deployed to production" condition should match `slack.deployment.succeeded` alongside `github.deployment.success`; the deploy fact is the event to fire on, never the `slack.message.*` beside it.

## When a post counts

All of these must hold:

1. A bot or app wrote it: `bot_id`, `app_id` or subtype `bot_message`. People saying "deploying to prod" never count.
2. The text (with attachment text) says a deploy goes to production: a deploy word (deploy, swap, promote, release, roll out, ship, `:rocket:`) followed on the same line by "to/into/on production" or `2prod` (`main2prod`), or "production deploy" / "production swap". A PR title that merely contains "production" and "release" does not count.
3. It names no other environment (staging, stage, preview, sandbox, qa, canary, dev, test). "Deployed to staging, promoting to production next" is ambiguous and stays quiet.
4. It is not a question ("Ship to production?").

The state is `failed` for the whole words failed, failure, rolled back, reverted, aborted, or `:x:`, `:rotating_light:`; `succeeded` for succeeded, success, complete(d), done, finished, deployed, swapped, promoted, released, shipped, live, `:white_check_mark:`; otherwise `started`. "0 errors, no rollback needed" is not a failure.

An edit emits a new fact only when its state or links differ from the message before the edit.

It links to a chain only through a GitHub pull request URL or a full-sha commit URL in the text (Slack writes them as `<https://github.com/o/r/pull/6856|#6856>`). A bare `#6856` or a short sha links nothing.

Progress replies that don't mention production ("Running migrations 3/5") stay ordinary thread replies.

## Assumed shape

We had no access to a real production-swap thread when this was built, so the matcher follows this assumed format (the fixtures in `packages/ledger/tests/sources/slack/deploy-fixtures.ts`):

- Root: `:rocket: *main2prod* Deploying <https://github.com/acme/app/pull/1|PR #1> (`1111111`) to production`
- Edit or reply: `:white_check_mark: *main2prod* Deployed <…|PR #1> to production in 4m 12s`, or `:white_check_mark: Production swap complete`
- Failure: `:x: *main2prod* Production deploy of <…|PR #1> failed, rolled back`

The real `#shipped` messages we did see stay quiet: `*dev2main* :rocket: PR #6856 … When CI is green, react with :rocket: to merge` and `:white_check_mark: *Merged into main* … `08942e0``. When a real production-swap sample is available, tune the lists in `deploy-mapping.ts` and add it to the fixtures.
