import { expect, test } from "bun:test";
import { classifyTriggerEvent } from "../../src/ambient/triggers/trigger-event";

test.each([
  "Whenever someone posts in my DMs, summarize any PRs that merged.",
  "When a message lands in #engineering, tell me which PRs got merged.",
  "Every weekday at 9, summarize any PRs that merged.",
  "On Fridays at 9 send a summary of merged PRs.",
  "Summarize any PRs that merged when someone posts in my DMs.",
  "Summarize what changed in any PRs that merged.",
  "When someone posts about a PR that merged, tell me.",
])("keeps the ordinary route for %s", (text) => {
  expect(classifyTriggerEvent(text)).toBe("ordinary");
});

test.each([
  "Whenever any PRs are merged, summarize the changes.",
  "When a PR merges into main, link it to its matching Todo item.",
  "Tell me when a pull request in avazal/web.app is merged.",
  "When any new PR is merged, link it to its matching Todo item.",
  "After someone merges a PR, send me a Slack DM.",
  "When a PR merges, send a message or get a Slack DM from the author.",
  "On GitHub PR merge, tell me.",
  "When a PR merges and has passing checks, notify #engineering.",
  "When a PR merges, send me a Slack DM or post a summary in #engineering.",
  "When a PR merges, send a Slack DM or post a summary.",
  "When a PR merges send me a Slack DM or post a summary in #engineering.",
  "When a PR merges into main send me a Slack DM or post a summary in #engineering.",
  "When a PR merges, then notify #engineering.",
  "When a PR merges, notify #engineering, or send me a DM.",
])("recognizes a GitHub merge event for %s", (text) => {
  expect(classifyTriggerEvent(text)).toBe("github");
  expect(classifyTriggerEvent(text, text)).toBe("ordinary");
});

test.each([
  "Whenever someone posts in my DMs or when any PRs are merged, summarize.",
  "When a PR merges or a pull request merges, summarize.",
  "When a PR is merged or #engineering gets a new Slack message, summarize.",
  "When a PR is merged or the #engineering channel receives a new Slack message, summarize.",
  "When a PR is merged or I get a new Slack DM, summarize.",
  "When the #engineering channel receives a new Slack message or a PR is merged, summarize.",
  "When I get a new Slack DM or a PR is merged, summarize.",
  "When a PR merges or production deploys, notify #engineering.",
  "When production deploys or a PR merges, notify #engineering.",
  "When a PR merges, or production deploys, notify #engineering.",
  "Notify #engineering when a PR merges, or production deploys.",
  "When a PR merges, send a Slack DM or post a summary when production deploys.",
  "Notify #engineering when a PR merges, or post a summary when production deploys.",
  "When a PR merges notify #engineering or when production deploys notify #releases.",
  "When a PR merges notify #engineering and when I get a Slack DM notify #support.",
  "When a PR merges, notify #engineering, or when production deploys, notify #releases.",
  "When a PR merges\nor production deploys, notify #engineering.",
  "When a PR merges,\nor production deploys, notify #engineering.",
  "When production deploys, or a PR merges, notify #engineering.",
  "When production deploys notify #releases or when a PR merges notify #engineering.",
  "On Fridays at 9 send a summary or when a PR merges notify #engineering.",
  "On Fridays at 9, send a summary, or when a PR merges, notify #engineering.",
  "When a PR merges and someone posts in #releases, summarize.",
  "When a PR merges, or a message arrives in Slack, summarize.",
  "When a PR merges or an email arrives, summarize.",
  "Every weekday at 9 and when a PR merges, summarize.",
  "When a PR merges and when a build finishes, summarize.",
  "When someone posts in my DMs or when someone posts in #support, summarize.",
])("asks for one event for %s", (text) => {
  expect(classifyTriggerEvent(text)).toBe("conflict");
});

test.each([
  ["every Friday send a summary", "conflict"],
  ["on Fridays at 9 send a summary", "conflict"],
  ["production deploys notify #releases", "conflict"],
  ["a Slack DM arrives", "conflict"],
  ["daily send a summary", "conflict"],
  ["a pull request merges notify me", "conflict"],
  ["someone posts in #releases notify me", "conflict"],
  ["I get a new Slack DM notify me", "conflict"],
  [
    "the #engineering channel receives a new Slack message notify me",
    "conflict",
  ],
  ["when production deploys notify #releases", "conflict"],
  ["post a summary when production deploys", "conflict"],
  ["post a summary in #engineering", "github"],
  ["send me another DM", "github"],
  ["a Slack DM", "github"],
] as const)("keeps the same routing after a delimited or inline action: %s", (tail, route) => {
  for (const delimiter of [" ", ", "]) {
    for (const continuation of [" or ", ",\nor "]) {
      expect(
        classifyTriggerEvent(
          `When a PR merges${delimiter}notify #engineering${continuation}${tail}.`
        )
      ).toBe(route);
    }
  }
});

test.each([
  "main",
  "the main branch",
])("keeps the same action routing with branch qualifier %s", (branch) => {
  for (const delimiter of [" ", ", "]) {
    expect(
      classifyTriggerEvent(
        `When a PR merges into ${branch}${delimiter}send me a Slack DM or post a summary in #engineering.`
      )
    ).toBe("github");
  }
});
