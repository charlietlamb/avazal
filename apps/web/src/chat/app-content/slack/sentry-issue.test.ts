import { expect, test } from "bun:test";
import { sentryIssue } from "@/chat/app-content/slack/sentry-issue";
import { slackBlocks } from "@/chat/app-content/slack/slack-blocks";
import { SENTRY_ISSUE_BLOCKS } from "@/components/dev/chat/scenes/chat-type-blocks";

const labelled = (blocks: typeof SENTRY_ISSUE_BLOCKS) => {
  const issue = sentryIssue(blocks);
  return issue === null
    ? null
    : {
        ...issue,
        fields: issue.fields.map((field) => [
          field.label,
          JSON.stringify(field.value),
        ]),
        controls: issue.controls.map((control) =>
          control.kind === "button"
            ? control.button.label
            : control.kind === "select" && control.select.placeholder
        ),
      };
};

test("a Sentry issue alert becomes one issue card", () => {
  const issue = labelled(SENTRY_ISSUE_BLOCKS);
  expect(issue).toMatchObject({
    kind: "issue",
    tone: "error",
    title: "Error",
    url: "https://useautumn.sentry.io/issues/6941022/",
    culprit: "generateV1Error(stripe.esm:Error)",
    note: {
      label: "Spreading",
      detail: "hit more than 3 unique Sentry users in the last hour",
    },
    alert: "Bug spreading",
    project: {
      name: "autumn-server",
      url: "https://useautumn.sentry.io/projects/autumn-server/",
    },
    shortId: "AUTUMN-SERVER-H0",
    controls: ["Fix with Seer", "Resolve", "Archive", "Select assignee"],
  });
  expect(issue?.fields.map(([label]) => label)).toEqual([
    "Events",
    "Users",
    "State",
    "First seen",
    "env",
    "service",
    "org_slug",
    "operation",
  ]);
  expect(issue?.fields[3]?.[1]).toContain('"Oct 1"');
  expect(issue?.message?.blocks[0]).toMatchObject({
    _tag: "Section",
    inlines: [
      { _tag: "Text" },
      { _tag: "Link", url: "https://dashboard.stripe.com/account" },
      { _tag: "Text", text: "." },
    ],
  });
  expect(slackBlocks(SENTRY_ISSUE_BLOCKS).map((block) => block.kind)).toEqual([
    "issue",
  ]);
});

test("blocks Sentry did not send fall back to the generic renderer", () => {
  const blocks = [
    ...SENTRY_ISSUE_BLOCKS.slice(0, -1),
    { type: "divider" },
    ...SENTRY_ISSUE_BLOCKS.slice(-1),
  ];
  expect(sentryIssue(blocks)).toBeNull();
  expect(sentryIssue(SENTRY_ISSUE_BLOCKS.slice(0, -1))).toBeNull();
});
