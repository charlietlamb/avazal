import { describe, expect, test } from "bun:test";
import type {
  Place,
  PlaceKind,
  RosterMember,
  SharedState,
} from "@avazal/chat/domain/rosters";
import {
  type UnfurlAudience,
  unfurlCard,
  unfurlView,
} from "@avazal/slack/render/unfurl";
import {
  type RosterMember as ArbitraryMember,
  coversRoster,
  HOME_TEAM,
  isInternal,
  PARTNER_TEAM,
  rosterPair,
} from "@avazal/testing/property/rosters";
import { assertProperty } from "@avazal/testing/property/runs";
import { FastCheck } from "effect";

const member = (
  id: string,
  { guest = false, team = HOME_TEAM } = {}
): RosterMember => ({ id, isGuest: guest, orgExternalId: team });

const place = (
  conversationId: string,
  kind: PlaceKind,
  members: readonly RosterMember[],
  shared: SharedState = "none"
): Place => ({ conversationId, kind, members, shared });

const audience = (
  source: Place | undefined,
  posting: Place | undefined,
  posterId = "U1"
): UnfurlAudience => ({
  posterId,
  posting: "C_POST",
  source: "C_SRC",
  rosters: {
    homeOrg: HOME_TEAM,
    places: new Map([
      ...(source === undefined ? [] : [["C_SRC", source] as const]),
      ...(posting === undefined ? [] : [["C_POST", posting] as const]),
    ]),
  },
});

const ann = member("U1");
const bea = member("U2");
const cal = member("U3");
const guest = member("U9", { guest: true });
const partner = member("U8", { team: PARTNER_TEAM });

const publicSource = place("C_SRC", "channel", [ann, bea, cal]);
const privateSource = place("C_SRC", "private", [ann, bea]);

describe("unfurlView", () => {
  test("UF-03 a Slack Connect channel gets the generic card for a public internal object", () => {
    expect(
      unfurlView(
        audience(
          publicSource,
          place("C_POST", "channel", [ann, partner], "external")
        )
      )
    ).toBe("generic");
  });

  test("UF-04 one single-channel guest in the posting channel reduces it to generic", () => {
    expect(
      unfurlView(
        audience(publicSource, place("C_POST", "channel", [ann, guest]))
      )
    ).toBe("generic");
    expect(
      unfurlView(
        audience(publicSource, place("C_POST", "private", [ann, guest]))
      )
    ).toBe("generic");
  });

  test("UF-05 a private source shows in full when every posting member is in it", () => {
    expect(
      unfurlView(
        audience(privateSource, place("C_POST", "private", [ann, bea]))
      )
    ).toBe("full");
  });

  test("UF-06 mixed membership gets the private-source wording", () => {
    expect(
      unfurlView(
        audience(privateSource, place("C_POST", "private", [ann, cal]))
      )
    ).toBe("private_source");
    expect(
      unfurlView(
        audience(privateSource, place("C_POST", "channel", [ann, bea]))
      )
    ).toBe("private_source");
  });

  test("UF-07 a shared posting channel never sees the private-source wording", () => {
    const withPartner = place("C_SRC", "private", [ann, bea, partner]);
    expect(
      unfurlView(
        audience(
          withPartner,
          place("C_POST", "private", [ann, partner], "external")
        )
      )
    ).toBe("generic");
    expect(
      unfurlView(
        audience(privateSource, place("C_POST", "private", [ann, guest]))
      )
    ).toBe("generic");
  });

  test("UF-08 a guest joining the posting channel reduces the next card", () => {
    const before = place("C_POST", "channel", [ann, bea]);
    const after = place("C_POST", "channel", [ann, bea, guest]);
    expect(unfurlView(audience(publicSource, before))).toBe("full");
    expect(unfurlView(audience(publicSource, after))).toBe("generic");
  });

  test("UF-12 an unsynced roster gets the generic card", () => {
    expect(
      unfurlView(audience(undefined, place("C_POST", "private", [ann])))
    ).toBe("generic");
    expect(unfurlView(audience(publicSource, undefined))).toBe("generic");
  });

  test("LK-15 a non-member poster of a private list gets the generic card, no content", () => {
    const posting = place("C_POST", "private", [cal]);
    expect(unfurlView(audience(privateSource, posting, "U3"))).toBe("generic");
    const blocks = JSON.stringify(
      unfurlCard(
        {
          url: "https://avazal.com/o/lst_F07QK2M9X1",
          sharerName: "Cal",
          workspaceName: "Autumn",
          content: {
            _tag: "List",
            title: "Secret launch",
            conversationName: "leadership",
            open: 2,
            done: 1,
            top: [],
          },
        },
        audience(privateSource, posting, "U3")
      )
    );
    expect(blocks).not.toContain("Secret launch");
    expect(blocks).not.toContain("leadership");
    expect(blocks).not.toContain("private channel");
  });
});

const toMember = (arbitrary: ArbitraryMember): RosterMember => ({
  id: arbitrary.userId,
  isGuest: arbitrary.isGuest,
  orgExternalId: arbitrary.teamId,
});

const KINDS: readonly PlaceKind[] = ["channel", "private", "group"];
const SHARED: readonly SharedState[] = ["none", "none", "external", "pending"];

const scenario = FastCheck.record({
  pair: rosterPair(),
  sourceKind: FastCheck.constantFrom(...KINDS),
  postingKind: FastCheck.constantFrom(...KINDS),
  sourceShared: FastCheck.constantFrom(...SHARED),
  postingShared: FastCheck.constantFrom(...SHARED),
});

describe("unfurlView property", () => {
  test("UF-02 content shows only when every posting member can see the object", () =>
    assertProperty(
      FastCheck.property(
        scenario,
        ({ pair, sourceKind, postingKind, sourceShared, postingShared }) => {
          const poster = pair.posting[0] ?? pair.members[0];
          if (poster === undefined) {
            return true;
          }
          const source = place(
            "C_SRC",
            sourceKind,
            pair.object.map(toMember),
            sourceShared
          );
          const posting = place(
            "C_POST",
            postingKind,
            pair.posting.map(toMember),
            postingShared
          );
          const sourceOpen =
            sourceKind === "channel" &&
            sourceShared === "none" &&
            isInternal(pair.object);
          const postingInternal =
            postingShared === "none" && isInternal(pair.posting);
          const everyoneSees = sourceOpen
            ? postingInternal
            : pair.posting.length > 0 &&
              coversRoster(pair.object, pair.posting);
          const posterSees = sourceOpen || coversRoster(pair.object, [poster]);
          const view = unfurlView(audience(source, posting, poster.userId));
          const expectFull =
            postingInternal &&
            everyoneSees &&
            posterSees &&
            (postingKind !== "channel" || sourceOpen);
          return (view === "full") === expectFull;
        }
      )
    ));
});
