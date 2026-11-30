import { describe, expect, test } from "bun:test";
import type { Place } from "@avazal/chat/domain/rosters";
import type { UnfurlSubject } from "@avazal/schema/slack/links";
import { unfurlCard } from "@avazal/slack/render/unfurl";

const URL = "https://avazal.com/o/lst_F07QK2M9X1";
const HOME = "T1";

const everyone = (kind: Place["kind"], id: string): Place => ({
  conversationId: id,
  kind,
  members: [{ id: "U1", isGuest: false, orgExternalId: HOME }],
  shared: "none",
});

const cardOf = (content: UnfurlSubject["content"]) =>
  JSON.stringify(
    unfurlCard(
      { url: URL, workspaceName: "Autumn", content },
      {
        posterId: "U1",
        posting: "C_POST",
        source: "C_SRC",
        rosters: {
          homeOrg: HOME,
          places: new Map([
            ["C_SRC", everyone("channel", "C_SRC")],
            ["C_POST", everyone("channel", "C_POST")],
          ]),
        },
      }
    )
  );

const URLS = /https?:\/\/[^"\\|>\s]+/g;

describe("unfurl emoji", () => {
  test("UF-10 custom, standard and unknown emoji names stay as :name: text and no image is embedded", () => {
    const card = cardOf({
      _tag: "List",
      title: ":partyparrot: Launch",
      conversationName: "general",
      open: 2,
      done: 0,
      top: [
        { title: ":tada: Ship it" },
        { title: ":not_a_real_emoji: Mystery", owner: "Bob :wave:" },
      ],
    });
    expect(card).toContain(":partyparrot: Launch");
    expect(card).toContain(":tada: Ship it");
    expect(card).toContain(":not_a_real_emoji: Mystery");
    expect(card).toContain("Bob :wave:");
    expect(card).not.toContain('"type":"image"');
    expect(card).not.toContain("image_url");
    expect([...card.matchAll(URLS)].map(([found]) => found)).toEqual([
      URL,
      URL,
    ]);
  });

  test("UF-10 an item title's emoji stays text", () => {
    const card = cardOf({
      _tag: "Item",
      title: ":custom_blob: Fix the sync",
      listTitle: ":rocket: Launch",
      status: "Open",
    });
    expect(card).toContain(":custom_blob: Fix the sync");
    expect(card).toContain(":rocket: Launch");
    expect(card).not.toContain('"type":"image"');
  });
});
