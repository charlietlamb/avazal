import { expect, it } from "bun:test";
import type { RosterSnapshot } from "../../chat/src/domain/members/roster";
import type { Rosters } from "../src/domain/triggers/routes";

const asRosters = (snapshot: RosterSnapshot): Rosters => snapshot;

it("a chat roster snapshot is a routes Rosters value", () => {
  const snapshot: RosterSnapshot = {
    homeOrg: "T0HOME",
    places: new Map([
      [
        "chcv_1",
        {
          conversationId: "chcv_1",
          kind: "private",
          members: [{ id: "U0ME", isGuest: false, orgExternalId: null }],
          shared: "none",
        },
      ],
    ]),
  };
  expect(asRosters(snapshot).places.get("chcv_1")?.members).toHaveLength(1);
});
