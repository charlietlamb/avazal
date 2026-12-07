import { describe, expect, test } from "bun:test";
import { editOf } from "../../src/sources/slack/mapping/edit-mapping";
import { postOf } from "../../src/sources/slack/mapping/message-mapping";
import { usersOf } from "../../src/sources/slack/mapping/message-people";

const channel = { id: "C1", name: "support", topic: "", teamId: "T1" };
const people = { UMAYA: { name: "Maya" }, UCHARLIE: { name: "Charlie" } };

describe("slack mention labels", () => {
  test("a mentioned person is looked up with the authors", () => {
    expect(
      usersOf({
        ts: "1.1",
        user: "UMAYA",
        text: "<@UCHARLIE> and <@UDAN|dan> can you look?",
      })
    ).toEqual(["UMAYA", "UCHARLIE", "UDAN"]);
  });

  test("a known mention carries the person's name", () => {
    expect(
      postOf(
        channel,
        { ts: "1.2", user: "UMAYA", text: "<@UCHARLIE> can you look?" },
        people
      ).event.text
    ).toBe("<@UCHARLIE|Charlie> can you look?");
  });

  test("an unknown mention keeps its markup and data keeps the ids", () => {
    const posted = postOf(
      channel,
      { ts: "1.3", user: "UMAYA", text: "<@UDAN|dan> and <@UCHARLIE>" },
      people
    ).event;
    expect(posted.text).toBe("<@UDAN|dan> and <@UCHARLIE|Charlie>");
    expect(posted.data).toMatchObject({ mentions: ["UDAN", "UCHARLIE"] });
  });

  test("a name with markup characters cannot break the mention", () => {
    expect(
      postOf(
        channel,
        { ts: "1.5", user: "UMAYA", text: "<@UODD> hi" },
        { UODD: { name: "a|b>c" } }
      ).event.text
    ).toBe("<@UODD|abc> hi");
  });

  test("an edit names its mentions too", () => {
    expect(
      editOf(
        channel,
        {
          ts: "1.4",
          user: "UMAYA",
          text: "<@UCHARLIE> now?",
          edited: { user: "UMAYA", ts: "2.0" },
        },
        { ts: "1.4", user: "UMAYA", text: "now?" },
        people
      )?.event.text
    ).toBe("<@UCHARLIE|Charlie> now?");
  });
  test("a channel with no name or topic stores neither", () => {
    const { data } = postOf(
      { ...channel, name: "" },
      { ts: "1.1", user: "UMAYA", text: "hi" },
      people
    ).event;
    expect(data).toMatchObject({ channel: "C1" });
    expect(Object.keys(data)).not.toContain("channelName");
    expect(Object.keys(data)).not.toContain("channelTopic");
  });
});
