const PULL = "https://github.com/acme/app/pull/1";
const BOT = { bot_id: "BDEPLOY", app_id: "ADEPLOY", subtype: "bot_message" };

export const deployBot = (ts: string, text: string, extra: object = {}) => ({
  type: "message",
  ts,
  text,
  ...BOT,
  ...extra,
});

export const DEPLOY = {
  started: `:rocket: *main2prod* Deploying <${PULL}|PR #1> (\`1111111\`) to production`,
  progress: "Running database migrations (3/5)",
  edited: `:white_check_mark: *main2prod* Deployed <${PULL}|PR #1> to production in 4m 12s`,
  replied: ":white_check_mark: Production swap complete",
  failed: `:x: *main2prod* Production deploy of <${PULL}|PR #1> failed, rolled back`,
};

export const QUIET = {
  dev2main:
    ":rocket: *dev2main* PR #6856 Fix billing totals. When CI is green, react with :rocket: to merge",
  merged: ":white_check_mark: *Merged into main* Fix billing totals `08942e0`",
  staging: `:rocket: Deploying <${PULL}|PR #1> to staging`,
  preview: `Preview deploy ready for <${PULL}|PR #1>`,
  alert: "Production error rate is above 2% for 5 minutes",
};

export const HUMAN_PROD = `deploying <${PULL}|PR #1> to prod now`;
export const BARE = "Deploying PR #6856 to production :rocket:";
