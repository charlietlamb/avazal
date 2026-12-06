import { story } from "../kit";
import { forge as f, tally as t } from "../orgs";

export const agents = [
  story(
    {
      id: "pay-agent-01",
      org: "tallyrail",
      title: "Index on payouts(account_id, created_at) via coding agent",
      family: "agent-pr",
      explicitness: "id",
      hardness: ["bot-author", "no-ticket-ref"],
    },
    [
      t.say(
        "eng",
        "mia",
        "09-23 10:00",
        "paraphrase",
        "@patchwork add a concurrent index on payouts (account_id, created_at desc), the list endpoint is seq scanning for big accounts. migration only, no code changes",
        { key: "pay-agent-01-root" }
      ),
      t.reply(
        "pay-agent-01-root",
        "patchwork",
        "09-23 10:01",
        "none",
        "On it. I'll open a pull request in tallyrail/api."
      ),
      t.pr(1060, "patchwork-agent[bot]", "09-23 10:09", "paraphrase", {
        title: "Add concurrent index on payouts(account_id, created_at DESC)",
        body: "Requested by Mia Kowalczyk in Slack: {{slack:pay-agent-01-root}}\n\n- `migrations/0139_payouts_account_created_idx.sql` with `CREATE INDEX CONCURRENTLY IF NOT EXISTS`\n- marked `-- no-transaction` for the migrator\n\nEXPLAIN on staging for the largest account: Seq Scan 1840ms → Index Scan 3.2ms.",
        branch: "patchwork/payouts-account-created-idx",
        files: 1,
        adds: 4,
        dels: 0,
        commits: 1,
        reviewers: ["mia"],
      }),
      t.reply(
        "pay-agent-01-root",
        "patchwork",
        "09-23 10:09",
        "id",
        "Opened {{pr:1060}}"
      ),
      t.review(1060, "mia", "09-23 10:30", "approved"),
      t.merge(1060, "mia", "09-23 10:31"),
      t.deploy([1060], "github-actions[bot]", "09-23 10:50"),
    ]
  ),
  story(
    {
      id: "pay-agent-02",
      org: "tallyrail",
      title: "Dead FX helpers removed by agent session",
      family: "agent-pr",
      explicitness: "id",
      hardness: ["bot-author", "no-slack"],
    },
    [
      t.ticket("PAY-460", "raj", "10-13 09:00", "none", {
        title: "Remove dead FX helpers flagged by knip",
        text: "`src/fx/legacy-rates.ts`, `convertWithSpread`, `roundFxHalfUp` — unused since the settlement rounding change.",
        assignee: "raj",
        priority: "Low",
        labels: ["cleanup"],
      }),
      t.pr(1061, "patchwork-agent[bot]", "10-13 11:20", "id", {
        title: "Remove unused FX helpers",
        body: "Session started by @rajv for PAY-460.\n\nRemoved 3 exports and 1 file, 212 lines. `bun run knip` clean, tests pass.",
        branch: "patchwork/remove-dead-fx-helpers",
        files: 4,
        adds: 0,
        dels: 212,
        commits: 1,
        reviewers: ["raj"],
      }),
      t.checks(1061, "10-13 11:31", "success"),
      t.review(1061, "raj", "10-13 12:00", "approved"),
      t.merge(1061, "raj", "10-13 12:01"),
      t.move("PAY-460", "linear-github", "10-13 12:01", "Done"),
    ]
  ),
  story(
    {
      id: "pay-agent-03",
      org: "tallyrail",
      title: "Payout arrival estimate in API",
      family: "linear-slack-link",
      explicitness: "id",
      hardness: ["url-only", "long-gap"],
    },
    [
      t.say(
        "eng",
        "priya",
        "10-02 15:00",
        "paraphrase",
        "merchants keep asking 'when will this payout land'. could the payout object have an estimated arrival date? we know the rail + bank holidays",
        { key: "pay-agent-03-root" }
      ),
      t.reply(
        "pay-agent-03-root",
        "raj",
        "10-02 15:30",
        "paraphrase",
        "we can do it for SEPA and Faster Payments reliably. ACH same-day vs next-day depends on cutoff. holidays calendar exists from the settlement scheduler"
      ),
      t.reply(
        "pay-agent-03-root",
        "lena",
        "10-02 15:40",
        "none",
        "and swift is a guess lol, i'd leave it null"
      ),
      t.ticket("PAY-461", "priya", "10-05 10:00", "paraphrase", {
        title: "estimated_arrival_date on payouts",
        assignee: "raj",
        priority: "Medium",
        labels: ["payouts", "api"],
      }),
      t.comment(
        "PAY-461",
        "priya",
        "10-05 10:01",
        "id",
        "context: {{slack:pay-agent-03-root}}"
      ),
      t.pr(1062, "raj", "10-14 11:00", "id", {
        title: "PAY-461 estimated_arrival_date for SEPA, FPS, ACH",
        body: "Null for SWIFT and unknown rails. Uses the settlement holiday calendar and rail cutoffs.",
        branch: "raj/pay-461-eta",
        files: 5,
        adds: 170,
        dels: 4,
        commits: 3,
        reviewers: ["lena"],
      }),
      t.review(1062, "lena", "10-14 15:00", "approved"),
      t.merge(1062, "raj", "10-14 15:10"),
      t.move("PAY-461", "linear-github", "10-14 15:10", "Done"),
    ]
  ),
  story(
    {
      id: "pay-agent-04",
      org: "tallyrail",
      title: "Mobile layout of payout detail",
      family: "linear-slack-link",
      explicitness: "paraphrase",
      hardness: ["url-only", "no-ticket-ref", "cross-channel"],
    },
    [
      t.say(
        "support",
        "dan",
        "11-02 09:30",
        "none",
        "A Loopmarket store manager says the payout page on her phone cuts off the amount column, she has to turn the phone sideways. Screenshot below.",
        { key: "pay-agent-04-root", files: ["IMG_4471.PNG"] }
      ),
      t.ticket("DASH-180", "priya", "11-02 12:00", "id", {
        title: "Payout detail unusable on mobile",
        text: "From support: {{slack:pay-agent-04-root}}\n\nStack the summary, make the line items table scroll horizontally.",
        assignee: "tomas",
        priority: "Medium",
        labels: ["dashboard", "mobile"],
      }),
      t.pr("dash#480", "tomas", "11-03 15:00", "paraphrase", {
        title: "payout detail: responsive summary + scrollable items 📱",
        branch: "tomas/payout-detail-mobile",
        files: 2,
        adds: 40,
        dels: 22,
        commits: 1,
        reviewers: ["fatima"],
      }),
      t.review("dash#480", "fatima", "11-03 17:00", "approved"),
      t.merge("dash#480", "tomas", "11-04 08:00"),
      t.move("DASH-180", "tomas", "11-04 08:05", "Done"),
    ]
  ),
  story(
    {
      id: "pay-agent-05",
      org: "tallyrail",
      title: "Timezone-dependent statements test fixed by agent",
      family: "agent-pr",
      explicitness: "vague",
      hardness: ["bot-author", "vague-reply", "no-ticket-ref"],
    },
    [
      t.say(
        "eng",
        "lena",
        "11-20 08:40",
        "paraphrase",
        "statements.test.ts fails for me locally every morning before 1am UTC lol. something assumes the date in UTC == local date",
        { key: "pay-agent-05-root" }
      ),
      t.reply(
        "pay-agent-05-root",
        "mia",
        "11-20 08:50",
        "vague",
        "can the bot take this? @patchwork"
      ),
      t.reply(
        "pay-agent-05-root",
        "patchwork",
        "11-20 08:51",
        "none",
        "Looking into it."
      ),
      t.pr(1063, "patchwork-agent[bot]", "11-20 09:05", "none", {
        title: "Use a fixed clock and TZ in statement period tests",
        body: "Requested by Mia Kowalczyk.\n\n`statementPeriodFor(new Date())` was compared against a period computed with local time. Tests now set `TZ=UTC` and freeze time at 2026-03-31T23:30:00Z, which also covers the month boundary.",
        branch: "patchwork/statements-test-fixed-clock",
        files: 1,
        adds: 14,
        dels: 6,
        commits: 1,
        reviewers: ["lena"],
      }),
      t.reply(
        "pay-agent-05-root",
        "patchwork",
        "11-20 09:05",
        "id",
        "Opened {{pr:1063}}"
      ),
      t.review(1063, "lena", "11-20 09:30", "approved", "ty robot"),
      t.merge(1063, "lena", "11-20 09:31"),
    ]
  ),
  story(
    {
      id: "frg-agent-01",
      org: "forgeline",
      title: "clap 4.5 bump by coding agent",
      family: "agent-pr",
      explicitness: "id",
      hardness: ["bot-author", "no-ticket-ref"],
    },
    [
      f.say(
        "dev",
        "kofi",
        "09-30 11:00",
        "paraphrase",
        "@coder bump clap to 4.5 in crates/cli and fix the deprecation warnings (`value_parser` stuff). don't touch anything else",
        { key: "frg-agent-01-root" }
      ),
      f.reply(
        "frg-agent-01-root",
        "coder",
        "09-30 11:01",
        "none",
        "Working on it."
      ),
      f.pr(2160, "forge-coder[bot]", "09-30 11:14", "paraphrase", {
        title: "Bump clap to 4.5 and resolve deprecations",
        body: "Requested by Kofi Mensah in Slack.\n\n- clap 4.4.18 → 4.5.20\n- replaced `value_parser!(u64)` style with typed args in 6 places\n- `cargo clippy -- -D warnings` clean",
        branch: "coder/clap-4-5",
        files: 7,
        adds: 31,
        dels: 29,
        commits: 1,
        reviewers: ["kofi"],
      }),
      f.reply(
        "frg-agent-01-root",
        "coder",
        "09-30 11:14",
        "id",
        "Opened {{pr:2160}}"
      ),
      f.review(
        2160,
        "kofi",
        "09-30 11:40",
        "approved",
        "nice, no behaviour change in `--help` output, diffed it"
      ),
      f.merge(2160, "kofi", "09-30 11:41"),
    ]
  ),
  story(
    {
      id: "frg-agent-02",
      org: "forgeline",
      title: "Agent fixes shell completion for zsh",
      family: "agent-pr",
      explicitness: "id",
      hardness: ["bot-author", "no-slack"],
    },
    [
      f.ticket("FRG-660", "marta", "10-15 10:00", "none", {
        title: "zsh completions don't complete task names",
        text: "`forge run <TAB>` completes files instead of tasks. bash works.",
        priority: "Low",
        labels: ["cli", "good-first-issue"],
      }),
      f.comment(
        "FRG-660",
        "kofi",
        "10-16 09:00",
        "none",
        "giving this one to the agent, it's well scoped"
      ),
      f.pr(2161, "forge-coder[bot]", "10-16 09:20", "id", {
        title: "Dynamic task completion for zsh",
        body: "Resolves FRG-660. Session started by @kmensah.\n\nzsh completion now calls `forge __complete tasks` like bash does.",
        branch: "coder/frg-660-zsh-tasks",
        files: 2,
        adds: 22,
        dels: 3,
        commits: 1,
        reviewers: ["marta"],
      }),
      f.review(
        2161,
        "marta",
        "10-16 13:00",
        "approved",
        "tested on my machine, works :)"
      ),
      f.merge(2161, "kofi", "10-16 14:00"),
      f.move("FRG-660", "linear-github", "10-16 14:00", "Done"),
    ]
  ),
  story(
    {
      id: "frg-agent-03",
      org: "forgeline",
      title: "Project switcher keyboard shortcut",
      family: "linear-slack-link",
      explicitness: "paraphrase",
      hardness: ["url-only", "no-ticket-ref"],
    },
    [
      f.say(
        "dev",
        "ana",
        "10-19 17:00",
        "paraphrase",
        "i switch projects 50x a day in the web app. cmd+k project switcher pls? like linear",
        { key: "frg-agent-03-root" }
      ),
      f.reply(
        "frg-agent-03-root",
        "ines",
        "10-19 17:10",
        "vague",
        "ooh yes I'd love to do this :sparkles:"
      ),
      f.reply(
        "frg-agent-03-root",
        "greg",
        "10-19 18:00",
        "none",
        "Make sure it doesn't hijack cmd+k inside the log search input."
      ),
      f.ticket("FRG-661", "ines", "10-20 09:00", "paraphrase", {
        title: "Cmd+K project switcher",
        assignee: "ines",
        priority: "Low",
        labels: ["web"],
      }),
      f.comment(
        "FRG-661",
        "ines",
        "10-20 09:01",
        "id",
        "discussion here {{slack:frg-agent-03-root}}"
      ),
      f.pr("web#680", "ines", "10-22 11:00", "paraphrase", {
        title: "Command palette for switching projects",
        body: "cmd/ctrl+k, fuzzy search, recent first. Ignored when focus is in an input (thanks Greg).",
        branch: "ines/project-palette",
        files: 4,
        adds: 160,
        dels: 2,
        commits: 3,
        reviewers: ["ana"],
      }),
      f.review("web#680", "ana", "10-22 16:00", "approved", "😍"),
      f.merge("web#680", "ines", "10-23 09:00"),
      f.move("FRG-661", "ines", "10-23 09:05", "Done"),
    ]
  ),
  story(
    {
      id: "frg-agent-04",
      org: "forgeline",
      title: "Redis eviction incident follow-up",
      family: "linear-slack-link",
      explicitness: "id",
      hardness: ["url-only", "typos"],
    },
    [
      f.say(
        "dev",
        "noah",
        "11-10 03:20",
        "none",
        "redis maxmemory hit, evicting session keys. everyone got logged out. bumped instance to r7g.large as a stopgap",
        { key: "frg-agent-04-root" }
      ),
      f.reply(
        "frg-agent-04-root",
        "greg",
        "11-10 14:00",
        "none",
        "The device-code entries have no TTL in one code path, that's probably what's filling it."
      ),
      f.ticket("OPS-120", "noah", "11-10 14:30", "id", {
        title: "redis filled up by device codes without ttl",
        text: "incident thread: {{slack:frg-agent-04-root}}\n\n- set ttl on all device code writes\n- separate redis db for sessions w noeviction",
        assignee: "noah",
        priority: "High",
        labels: ["incident", "infra"],
      }),
      f.pr(2162, "noah", "11-11 09:00", "id", {
        title: "OPS-120 ttl on device codes, sessions in own redis db",
        branch: "noah/ops-120-redis",
        files: 3,
        adds: 25,
        dels: 8,
        commits: 1,
        reviewers: ["greg", "marta"],
      }),
      f.review(2162, "greg", "11-11 15:00", "approved"),
      f.merge(2162, "noah", "11-11 15:10"),
      f.move("OPS-120", "linear-github", "11-11 15:10", "Done"),
    ]
  ),
  story(
    {
      id: "frg-agent-05",
      org: "forgeline",
      title: "Uploader integration test retries (agent attempt closed)",
      family: "agent-pr",
      explicitness: "vague",
      hardness: ["bot-author", "multi-pr", "no-ticket-ref"],
    },
    [
      f.say(
        "dev",
        "jess",
        "11-24 18:00",
        "paraphrase",
        "@coder the uploader integration test flakes on S3 503s, add retries to the test client",
        { key: "frg-agent-05-root" }
      ),
      f.pr(2163, "forge-coder[bot]", "11-24 18:15", "paraphrase", {
        title: "Retry flaky uploader integration test up to 3 times",
        body: "Requested by Jess Park in Slack. Wraps the test body in a retry loop.",
        branch: "coder/retry-uploader-test",
        files: 1,
        adds: 12,
        dels: 2,
        commits: 1,
        reviewers: ["jess"],
      }),
      f.reply(
        "frg-agent-05-root",
        "coder",
        "11-24 18:15",
        "id",
        "Opened {{pr:2163}}"
      ),
      f.remark(
        2163,
        "jess",
        "11-24 19:00",
        "none",
        "not what I meant, retrying the whole test hides real failures. the fake should return 503 deterministically and the client should retry. closing, will do it myself"
      ),
      f.close(2163, "jess", "11-24 19:01"),
      f.pr(2164, "jess", "11-25 17:00", "vague", {
        title:
          "uploader test: deterministic 503 injection instead of real S3 flakiness",
        body: "Follow-up to the bot's attempt. Fake S3 now injects SlowDown on the 2nd PUT; asserts the client retried exactly once.",
        branch: "jess/uploader-503-injection",
        files: 2,
        adds: 40,
        dels: 5,
        commits: 1,
        reviewers: ["greg"],
      }),
      f.review(2164, "greg", "11-25 20:00", "approved"),
      f.merge(2164, "jess", "11-26 09:00"),
    ]
  ),
];
