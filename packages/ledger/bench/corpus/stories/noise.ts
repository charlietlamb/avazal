import { noise } from "../kit";
import { forge as f, tally as t } from "../orgs";
import type { Noise } from "../types";

export const noises: readonly Noise[] = [
  noise("tallyrail", "dependabot-axios", [
    t.pr(1100, "dependabot[bot]", "09-06 04:12", "none", {
      title: "Bump axios from 1.7.2 to 1.7.7",
      body: "Bumps [axios](https://github.com/axios/axios) from 1.7.2 to 1.7.7.\n\nDependabot will resolve any conflicts with this PR as long as you don't alter it yourself.",
      branch: "dependabot/npm_and_yarn/axios-1.7.7",
      files: 2,
      adds: 9,
      dels: 9,
      commits: 1,
      labels: ["dependencies"],
    }),
    t.checks(1100, "09-06 04:20", "success"),
    t.merge(1100, "sam", "09-08 13:00"),
  ]),
  noise("tallyrail", "dependabot-types-node", [
    t.pr("dash#500", "dependabot[bot]", "10-11 04:03", "none", {
      title: "Bump @types/node from 22.7.4 to 22.7.5",
      body: "Bumps @types/node from 22.7.4 to 22.7.5.",
      branch: "dependabot/npm_and_yarn/types/node-22.7.5",
      files: 2,
      adds: 4,
      dels: 4,
      commits: 1,
      labels: ["dependencies"],
    }),
    t.merge("dash#500", "tomas", "10-14 08:00"),
  ]),
  noise("tallyrail", "dependabot-zod", [
    t.pr(1102, "dependabot[bot]", "11-15 04:10", "none", {
      title: "Bump zod from 3.23.8 to 3.24.1",
      body: "Bumps zod from 3.23.8 to 3.24.1.",
      branch: "dependabot/npm_and_yarn/zod-3.24.1",
      files: 2,
      adds: 6,
      dels: 6,
      commits: 1,
      labels: ["dependencies"],
    }),
    t.checks(1102, "11-15 04:18", "failure"),
    t.close(1102, "raj", "11-17 10:00"),
  ]),
  noise("tallyrail", "readme-badges", [
    t.pr(1101, "ben", "10-04 06:00", "none", {
      title: "README: badges + local setup section",
      branch: "ben/readme",
      files: 1,
      adds: 30,
      dels: 4,
      commits: 1,
    }),
    t.merge(1101, "ben", "10-04 06:01"),
  ]),
  noise("tallyrail", "grafana-chatter", [
    t.reply(
      "pay-canon-04-root",
      "tomas",
      "10-06 14:16",
      "none",
      "unrelated but is grafana slow for anyone else rn"
    ),
    t.reply(
      "pay-canon-04-root",
      "sam",
      "10-06 14:18",
      "none",
      "it's the same 40 rps making the dashboards query heavy, give it a min"
    ),
  ]),
  noise("tallyrail", "storybook-chatter", [
    t.reply(
      "pay-look-03-q",
      "oscar",
      "10-01 08:40",
      "none",
      "btw is storybook broken for anyone else after pulling main? `Cannot find module '@storybook/react-vite'`"
    ),
    t.reply(
      "pay-look-03-q",
      "tomas",
      "10-01 08:45",
      "none",
      "bun install, someone bumped it"
    ),
  ]),
  noise("tallyrail", "oncall", [
    t.say(
      "eng",
      "mia",
      "09-05 15:00",
      "none",
      "who's on call this weekend? pagerduty says sam but sam is at a wedding",
      { key: "noise-pay-oncall" }
    ),
    t.reply(
      "noise-pay-oncall",
      "raj",
      "09-05 15:10",
      "none",
      "I'll swap, sam owes me a pint"
    ),
    t.reply("noise-pay-oncall", "sam", "09-05 15:12", "none", "🍺 deal"),
  ]),
  noise("tallyrail", "replica-access", [
    t.say(
      "eng",
      "oscar",
      "09-18 10:00",
      "none",
      "how do I get read access to the prod replica? want to check something for my own understanding of the payouts schema, nothing urgent",
      { key: "noise-pay-replica" }
    ),
    t.reply(
      "noise-pay-replica",
      "sam",
      "09-18 10:30",
      "none",
      "request in #it with your github handle, it goes through teleport. read only, 8h sessions"
    ),
  ]),
  noise("tallyrail", "rounding-til", [
    t.say(
      "eng",
      "tomas",
      "10-20 16:00",
      "none",
      'TIL `Math.round(-0.5)` is `-0` in JS and `(-0).toFixed(2)` is "0.00" but `Object.is(-0, 0)` is false. rounding is cursed 🙃'
    ),
    t.say(
      "eng",
      "lena",
      "10-20 16:05",
      "none",
      "never use Math.round for money, i will die on this hill"
    ),
  ]),
  noise("tallyrail", "sales-win", [
    t.say(
      "eng",
      "priya",
      "11-20 18:00",
      "none",
      "Orchard Supply signed the annual plan!! first deal where the self-serve onboarding did all the work. thank you all 🎉"
    ),
  ]),
  noise("tallyrail", "aws-bill", [
    t.say(
      "eng",
      "sam",
      "11-02 14:00",
      "none",
      "aws bill +12% in october. mostly nat gateway egress, looking into it next week",
      { key: "noise-pay-aws" }
    ),
    t.reply(
      "noise-pay-aws",
      "ben",
      "11-02 20:00",
      "none",
      "VPC endpoints for S3 and ECR, we talked about this in may"
    ),
  ]),
  noise("tallyrail", "retro", [
    t.say(
      "eng",
      "mia",
      "10-15 09:00",
      "none",
      "reminder: retro thursday 15:00 CET. add stuff to the board before"
    ),
  ]),
  noise("tallyrail", "support-question", [
    t.say(
      "support",
      "dan",
      "10-03 11:00",
      "none",
      "Does anyone know if we're PCI DSS level 1 or 2 right now? A prospect's procurement form asks.",
      { key: "noise-pay-pci" }
    ),
    t.reply(
      "noise-pay-pci",
      "ben",
      "10-03 16:00",
      "none",
      "level 1 service provider since march. AOC is in the security folder in drive"
    ),
  ]),
  noise("tallyrail", "unworked-tickets", [
    t.ticket("PAY-499", "priya", "09-30 20:00", "none", {
      title: "Explore Pix payments for Brazil",
      text: "Two prospects asked. Not now, just collecting notes.",
      priority: "Low",
      labels: ["research"],
    }),
    t.ticket("DASH-199", "fatima", "11-10 10:00", "none", {
      title: "Dark mode",
      priority: "No priority",
      labels: ["design"],
    }),
    t.comment("DASH-199", "tomas", "11-10 11:00", "none", "+1 my eyes at 1am"),
  ]),
  noise("tallyrail", "payout-day", [
    t.say(
      "support",
      "dan",
      "11-27 09:00",
      "none",
      "Heads up: US Thanksgiving today, ACH payouts will settle Monday. I've pinned a note in the help center."
    ),
  ]),
  noise("forgeline", "dependabot-tokio", [
    f.pr(2200, "dependabot[bot]", "09-12 04:00", "none", {
      title: "Bump tokio from 1.40.0 to 1.41.0",
      body: "Bumps tokio from 1.40.0 to 1.41.0.",
      branch: "dependabot/cargo/tokio-1.41.0",
      files: 2,
      adds: 14,
      dels: 14,
      commits: 1,
      labels: ["dependencies", "rust"],
    }),
    f.merge(2200, "kofi", "09-12 09:00"),
  ]),
  noise("forgeline", "dependabot-next", [
    f.pr("web#700", "dependabot[bot]", "10-20 04:05", "none", {
      title: "Bump next from 15.1.0 to 15.1.3",
      body: "Bumps next from 15.1.0 to 15.1.3.",
      branch: "dependabot/npm_and_yarn/next-15.1.3",
      files: 2,
      adds: 30,
      dels: 30,
      commits: 1,
      labels: ["dependencies"],
    }),
    f.close("web#700", "dependabot[bot]", "10-27 04:06"),
    f.pr("web#702", "dependabot[bot]", "10-27 04:07", "none", {
      title: "Bump next from 15.1.0 to 15.2.0",
      body: "Bumps next from 15.1.0 to 15.2.0. Supersedes #700.",
      branch: "dependabot/npm_and_yarn/next-15.2.0",
      files: 2,
      adds: 34,
      dels: 34,
      commits: 1,
      labels: ["dependencies"],
    }),
  ]),
  noise("forgeline", "rustfmt", [
    f.pr(2201, "kofi", "11-01 10:00", "none", {
      title: "chore: rustfmt with 2024 edition style",
      branch: "kofi/rustfmt-2024",
      files: 88,
      adds: 410,
      dels: 402,
      commits: 1,
      reviewers: ["jess"],
    }),
    f.review(
      2201,
      "jess",
      "11-01 17:00",
      "approved",
      "the diff of the century"
    ),
    f.merge(2201, "kofi", "11-02 08:00"),
  ]),
  noise("forgeline", "pricing-typo", [
    f.pr("web#701", "hana", "10-08 09:00", "none", {
      title: 'Fix typo on pricing page ("unlimted")',
      branch: "hana/pricing-typo",
      files: 1,
      adds: 1,
      dels: 1,
      commits: 1,
    }),
    f.merge("web#701", "hana", "10-08 09:01"),
  ]),
  noise("forgeline", "harbor-renewal", [
    f.reply(
      "frg-cust-04-root",
      "ana",
      "11-02 16:30",
      "none",
      "unrelated: Harbor's renewal call moved to thursday, leo can you join?"
    ),
    f.reply("frg-cust-04-root", "leo", "11-02 16:31", "none", "yep"),
  ]),
  noise("forgeline", "lunch", [
    f.say(
      "dev",
      "ines",
      "09-19 12:05",
      "none",
      "pastéis de nata in the office kitchen, first come first served :sparkles:"
    ),
  ]),
  noise("forgeline", "conference", [
    f.say(
      "dev",
      "greg",
      "10-03 19:00",
      "none",
      "My RustConf talk on content-addressed caches is up: https://youtube.com/watch?v=Qf3kR8vX1zA — the Q&A at 31:00 has a question about cache poisoning that I think we should write a blog post about.",
      { key: "noise-frg-talk" }
    ),
    f.reply(
      "noise-frg-talk",
      "hana",
      "10-04 09:00",
      "none",
      "I'd love to help with that post!"
    ),
  ]),
  noise("forgeline", "laptop", [
    f.say(
      "dev",
      "marta",
      "10-12 08:30",
      "none",
      "my laptop died this morning 😭 working from the backup machine, slower to respond today"
    ),
  ]),
  noise("forgeline", "cache-question", [
    f.say(
      "dev",
      "marta",
      "11-12 11:00",
      "none",
      "dumb question: why do we store cache artifacts content-addressed instead of by task key? reading the code and trying to understand",
      { key: "noise-frg-cas" }
    ),
    f.reply(
      "noise-frg-cas",
      "jess",
      "11-12 17:00",
      "none",
      "not dumb! two different tasks often produce identical outputs (e.g. codegen). content addressing dedupes them. the task key just points at the content hash in the index. there's a diagram in docs/internals/cache.md"
    ),
    f.reply(
      "noise-frg-cas",
      "marta",
      "11-12 17:05",
      "none",
      "ohh that makes sense, thanks!"
    ),
  ]),
  noise("forgeline", "vacation", [
    f.say(
      "dev",
      "noah",
      "11-26 08:00",
      "none",
      "off thu-fri, greg has the infra pager"
    ),
  ]),
  noise("forgeline", "unworked-tickets", [
    f.ticket("FRG-699", "greg", "09-20 22:00", "none", {
      title: "RFC: plugin system for custom task runners",
      text: "Long-form doc linked. Not scheduled.",
      priority: "No priority",
      labels: ["rfc"],
    }),
    f.comment(
      "FRG-699",
      "kofi",
      "09-22 10:00",
      "none",
      "read it, left comments in the doc. wasm or subprocess is the real question"
    ),
    f.ticket("OPS-199", "noah", "11-15 10:00", "none", {
      title: "evaluate karpenter vs cluster autoscaler",
      priority: "Low",
      labels: ["infra"],
    }),
  ]),
  noise("forgeline", "customer-praise", [
    f.say(
      "help",
      "leo",
      "10-29 18:00",
      "none",
      "Quillstack's CTO tweeted that forge cut their CI from 22 min to 6. Screenshot for the wall of love.",
      { files: ["tweet.png"] }
    ),
  ]),
  noise("forgeline", "help-unrelated", [
    f.say(
      "help",
      "leo",
      "11-18 15:00",
      "none",
      "Does anyone know if our DPA covers subprocessors in India? Pendant's legal team asks.",
      { key: "noise-frg-dpa" }
    ),
    f.reply(
      "noise-frg-dpa",
      "ana",
      "11-18 17:00",
      "none",
      "yes, listed in the subprocessors page. send them that"
    ),
  ]),
  noise("forgeline", "release-orphans", [
    f.say(
      "releases",
      "relbot",
      "11-02 12:00",
      "none",
      "forge v0.33.4 released\n• chore: rustfmt with 2024 edition style\n• internal refactors"
    ),
  ]),
];
