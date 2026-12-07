import { describe, expect, test } from "bun:test";
import { askTitle } from "../../src/inbox/store/ask-title";

const CHARLIE = "slack:user:T1:UCHARLIE";
const NAMES = new Map([["slack:user:T1:UDAN", "Dan Wu"]]);

const slack = (text?: string) =>
  askTitle(
    "slack",
    {
      title: "Message in #support",
      data: { teamId: "T1" },
      ...(text === undefined ? {} : { text }),
    },
    CHARLIE,
    (actor) => NAMES.get(actor)
  );

describe("ask titles", () => {
  test("a Slack ask reads as its own words without the addressee mention", () => {
    expect(slack("<@UCHARLIE> can Globex get the export fix this week?")).toBe(
      "Can Globex get the export fix this week?"
    );
  });

  test("Slack tokens and escapes become plain text", () => {
    expect(
      slack(
        "Ask <@UDAN> and <@UNOBODY> in <#C1|support> about <https://acme.test/x|the *export*>,\n\n  <!here> R&amp;D &lt;3 <https://acme.test>"
      )
    ).toBe(
      "Ask @Dan Wu and @someone in #support about the export, @here R&D <3 https://acme.test"
    );
  });

  test("long asks clip to 300 characters", () => {
    expect(slack("a".repeat(400))).toHaveLength(300);
  });

  test("a file-only post and other sources keep the event title", () => {
    expect(slack()).toBe("Message in #support");
    expect(slack("<@UCHARLIE>")).toBe("Message in #support");
    expect(
      askTitle(
        "github",
        { title: "Review #1192", text: "body" },
        CHARLIE,
        () => undefined
      )
    ).toBe("Review #1192");
  });
});
