import { describe, expect, test } from "bun:test";
import { attachmentsOf } from "../../../src/sources/slack/mapping/text-signals";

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
        from: undefined,
        service: "Vercel",
        text: "acme/app#7 merged\nResolves ENG-12\nBranch: eng-13-retry\nLinked ENG-14\n*PR* #9",
      },
    ]);
  });

  test("leave text out when an attachment has none", () => {
    expect(
      attachmentsOf([{ title: "PR 884", service_name: "GitHub" }])
    ).toEqual([
      {
        title: "PR 884",
        link: undefined,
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
