import { type Lexicon, parseTerms } from "./lexicon";

export const testLexicon: Lexicon = {
  channels: [
    "fulfilment-dev",
    "payments-squad",
    "client-sdk",
    "reliability",
    "ops-bridge",
    "insights-lab",
  ],
  codes: ["OST", "TDW", "PNC", "HLV", "SLT", "KRW"],
  repos: ["core", "portal", "agent", "pipeline"],
  verbs: parseTerms(`
Throttle|slow down|rate limit
Reindex|rebuild the lookup for|refresh
Encrypt|lock down|scramble at rest
Snapshot|take point-in-time copies of|archive
Rotate|swap out|renew
Batch|bundle together|group up
`),
  objects: parseTerms(`
ledger sync|the books sync|accounting reconciliation
push notification|phone alerts|notification pings
avatar upload|profile pictures|picture uploads
report scheduler|scheduled reports|the recurring report job
api key|developer credentials|access keys
shipping label|parcel labels|dispatch stickers
tax rule|vat handling|the levy calculator
playlist cache|saved queue data|the listening list store
`),
  quals: parseTerms(`
for enterprise tenants|on big customer accounts|for the large clients
after midnight rollover|right after the day changes|past the nightly cutover
on slow networks|with bad connectivity|over flaky wifi
in sandbox mode|inside the test environment|in the staging sandbox
during failover|while we switch regions|when the standby takes over
for legacy clients|on old app versions|for outdated integrations
`),
};
