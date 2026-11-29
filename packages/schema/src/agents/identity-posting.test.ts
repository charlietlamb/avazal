import { describe, expect, test } from "bun:test";
import { Either } from "effect";
import { ChatWorkspaceId, ExternalId } from "../chat/ids";
import { type ActingIdentity, AgentIdentityId } from "./identity";
import { botCapabilities, botStatus, planPosting } from "./identity-posting";

const ownerId = ExternalId.make("U0ALICE");
const workspaceId = ChatWorkspaceId.make("chws_test");

const acting = (overrides: Partial<ActingIdentity> = {}): ActingIdentity => ({
  persona: {
    identityId: AgentIdentityId.make("agid_claude"),
    name: "Claude",
    handle: "claude",
    avatarUrl: "https://cdn.test/c.png",
    instructions: "",
  },
  reach: { _tag: "Owner" },
  audience: "owner",
  posting: { _tag: "SharedBot" },
  postAsOwnerFallback: false,
  ...overrides,
});

const LEGACY = [
  "chat:write",
  "chat:write.customize",
  "chat:write.public",
  "users:read",
];
const FULL = [
  ...LEGACY,
  "app_mentions:read",
  "channels:history",
  "im:history",
  "im:read",
  "im:write",
];

const rungOf = (
  identity: ActingIdentity,
  scopes: readonly string[] | null,
  below?: "Persona" | "Plain"
) =>
  Either.map(
    planPosting(
      identity,
      scopes === null ? null : botCapabilities(scopes),
      ownerId,
      below
    ),
    (plan) => plan._tag
  );

describe("botCapabilities", () => {
  test.each([
    [[], { post: false, persona: false, hear: false, dm: false }],
    [["chat:write"], { post: true, persona: false, hear: false, dm: false }],
    [LEGACY, { post: true, persona: true, hear: false, dm: false }],
    [FULL, { post: true, persona: true, hear: true, dm: true }],
  ])("%j", (scopes, capabilities) => {
    expect(botCapabilities(scopes)).toEqual(capabilities);
  });
});

describe("botStatus", () => {
  test("no grant is not installed and needs no reinstall", () => {
    expect(botStatus(workspaceId, null)).toMatchObject({
      installed: false,
      reinstall: false,
      missingScopes: [],
    });
  });

  test("a grant from before the hearing scopes needs a reinstall", () => {
    expect(botStatus(workspaceId, LEGACY)).toMatchObject({
      installed: true,
      reinstall: true,
      missingScopes: [
        "app_mentions:read",
        "channels:history",
        "im:history",
        "im:read",
        "im:write",
      ],
    });
  });

  test("a full grant is ready", () => {
    expect(botStatus(workspaceId, FULL)).toMatchObject({
      installed: true,
      reinstall: false,
      missingScopes: [],
    });
  });
});

describe("planPosting", () => {
  test("a grant with chat:write.customize posts as the persona", () => {
    expect(rungOf(acting(), FULL)).toEqual(Either.right("Persona"));
  });

  test("a grant without chat:write.customize posts plain with a byline", () => {
    expect(rungOf(acting(), ["chat:write"])).toEqual(Either.right("Plain"));
  });

  test("no grant refuses with install, never as the owner", () => {
    expect(rungOf(acting(), null)).toEqual(Either.left("install"));
  });

  test("a grant that cannot post refuses with reinstall", () => {
    expect(rungOf(acting(), ["users:read"])).toEqual(Either.left("reinstall"));
  });

  test("a failed persona post steps down to plain", () => {
    expect(rungOf(acting(), FULL, "Persona")).toEqual(Either.right("Plain"));
  });

  test("a failed plain post refuses without the owner's opt-in", () => {
    expect(rungOf(acting(), FULL, "Plain")).toEqual(Either.left("reinstall"));
  });

  test("post as me when the bot can't is used only once opted in", () => {
    const opted = acting({ postAsOwnerFallback: true });
    expect(rungOf(opted, null)).toEqual(Either.right("AsOwner"));
    expect(rungOf(opted, FULL, "Plain")).toEqual(Either.right("AsOwner"));
    expect(rungOf(opted, FULL)).toEqual(Either.right("Persona"));
  });

  test("an AsOwner identity always posts as the owner and never steps down", () => {
    const asOwner = acting({ posting: { _tag: "AsOwner" } });
    expect(rungOf(asOwner, FULL)).toEqual(Either.right("AsOwner"));
    expect(rungOf(asOwner, null)).toEqual(Either.right("AsOwner"));
  });

  test("the plain rung names the owner for its byline", () => {
    expect(
      planPosting(acting(), botCapabilities(["chat:write"]), ownerId)
    ).toEqual(
      Either.right({ _tag: "Plain", persona: acting().persona, ownerId })
    );
  });
});
