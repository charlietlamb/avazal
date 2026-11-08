import { expect, test } from "bun:test";
import { mentionedMemberIds } from "@/documents/document/document-mentions";

test("collects each mentioned Slack member once", () => {
  expect(
    mentionedMemberIds(
      [
        "- [ ] <@U0A4D5VEARG> Stop responding",
        "- [x] <@U0A4D5VEARG> evals and <@W0ENTERPRISE|Sam>",
        "![](@U0BLTEB82R4)",
        "<#C0TEAM> <!here> <@> email@U0NOTAMENTION",
      ].join("\n")
    )
  ).toEqual(["U0A4D5VEARG", "W0ENTERPRISE", "U0BLTEB82R4"]);
});
