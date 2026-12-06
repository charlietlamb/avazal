import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { askIdOf } from "../../src/asks/ask-id";
import {
  ADA,
  addressees,
  DAN,
  event,
  GRACE,
  mention,
  ORG,
  PR,
  plan,
  ROOT,
  review,
} from "./plan-support";

describe("ask plan addressing", () => {
  test("a mention addresses each mentioned Slack user by actor key", () => {
    expect(addressees(plan(mention("UDAN", "UINES")))).toEqual([
      DAN,
      "slack:user:T1:UINES",
    ]);
  });

  test("a review request addresses the requested reviewer as a decide ask", () => {
    const [write] = plan(review(ADA, GRACE)).writes;
    expect(write).toMatchObject({
      id: askIdOf(ORG, PR, GRACE),
      addressee: GRACE,
      asker: ADA,
      kind: "decide",
      reason: "review",
      closes: Option.none(),
    });
  });

  test("nobody asks themselves and agents neither ask nor get asked", () => {
    expect(addressees(plan(mention("UMAYA")))).toEqual([]);
    expect(plan(review(GRACE, GRACE)).writes).toEqual([]);
    expect(plan(review("github:bot:renovate", GRACE)).writes).toEqual([]);
    expect(plan(review(ADA, "github:bot:copilot")).writes).toEqual([]);
    const fromBot = event({
      actor: "slack:bot:T1:B1",
      data: { teamId: "T1", mentions: ["UDAN"] },
    });
    expect(addressees(plan(fromBot))).toEqual([]);
  });

  test("text an app wrote neither asks nor resolves, whatever its actor", () => {
    const appPost = event({
      actor: "slack:user:T1:ULINEAR",
      data: {
        teamId: "T1",
        mentions: ["UDAN"],
        provenance: { text: "agent" },
      },
    });
    expect(plan(appPost)).toMatchObject({ writes: [], judge: false });
  });

  test("one addressee gets one ask even when several cues name them", () => {
    const reply = event({
      id: "evt_2",
      subject: "slack:C1/2.000",
      data: { teamId: "T1", mentions: ["UDAN"] },
    });
    expect(addressees(plan(reply, { root: ROOT, rootAuthor: DAN }))).toEqual([
      DAN,
    ]);
  });
});
