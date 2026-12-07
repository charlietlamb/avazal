import { describe, expect, test } from "bun:test";
import {
  attachmentsOf,
  slackSegments,
} from "../../../src/sources/slack/mapping/text-signals";

describe("attachments", () => {
  test("keep the text, pretext, fields and block text bots put references in", () => {
    expect(
      attachmentsOf([
        {
          title: "Deploy succeeded",
          title_link: "https://vercel.com/acme/app/1",
          service_name: "Vercel",
          pretext: "acme/app#7 merged",
          text: "Resolves ENG-12",
          fields: [
            { title: "Branch", value: "eng-13-retry" },
            { title: "", value: "" },
          ],
          blocks: [
            {
              type: "section",
              text: { type: "mrkdwn", text: "Linked ENG-14" },
              fields: [{ type: "mrkdwn", text: "*PR* #9" }],
            },
          ],
        },
      ])
    ).toEqual([
      {
        title: "Deploy succeeded",
        link: "https://vercel.com/acme/app/1",
        author: undefined,
        from: undefined,
        service: "Vercel",
        text: "acme/app#7 merged\nResolves ENG-12\nBranch: eng-13-retry\nLinked ENG-14\n*PR* #9",
      },
    ]);
  });

  test("keep who wrote a shared message", () => {
    expect(
      attachmentsOf([
        {
          author_name: "sarath",
          from_url: "https://acme.slack.com/archives/C1/p1",
          text: "Medium has run clean for 24 h",
        },
      ])
    ).toEqual([
      expect.objectContaining({
        author: "sarath",
        from: "https://acme.slack.com/archives/C1/p1",
        text: "Medium has run clean for 24 h",
      }),
    ]);
  });

  test("leave text out when an attachment has none", () => {
    expect(
      attachmentsOf([{ title: "PR 884", service_name: "GitHub" }])
    ).toEqual([
      {
        title: "PR 884",
        link: undefined,
        author: undefined,
        from: undefined,
        service: "GitHub",
        text: undefined,
      },
    ]);
  });

  test("clip long text so a message stays within the data limit", () => {
    const [found] = attachmentsOf([{ text: "x".repeat(5000) }]);
    expect(found?.text?.length).toBe(2000);
  });
});

describe("slack segments", () => {
  test("mentions read as names, falling back to someone", () => {
    expect(
      slackSegments("<@U1|Owen> and <@U2> can u check on this one ?", (user) =>
        user === "U9" ? "Dan" : undefined
      )
    ).toEqual([
      { mention: true, text: "@Owen" },
      { mention: false, text: " and " },
      { mention: true, text: "@someone" },
      { mention: false, text: " can u check on this one ?" },
    ]);
  });

  test("unlabelled mentions resolve from known names", () => {
    expect(slackSegments("<@U9> hi", () => "Dan")).toEqual([
      { mention: true, text: "@Dan" },
      { mention: false, text: " hi" },
    ]);
  });

  test("channels, broadcasts, links and escapes read as Slack shows them", () => {
    expect(
      slackSegments(
        "<!here> see <#C1|support> &amp; <https://acme.test|the doc> &lt;3 &gt;",
        () => undefined
      )
    ).toEqual([
      { mention: true, text: "@here" },
      { mention: false, text: " see #support & the doc <3 >" },
    ]);
  });
});
