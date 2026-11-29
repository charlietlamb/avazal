import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import {
  type ChatWorkspaceId,
  type ExternalId,
  toConversationId,
} from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Exit, Layer } from "effect";
import type { ChatChange } from "../../src/domain/changes";
import { Rosters, RostersLive } from "../../src/repositories/members/rosters";
import {
  ChatTestLive,
  connectWorkspace,
  conversation,
  joined,
  MAYA,
  ME,
  setUpWorkspace,
  x,
} from "../chat-fixtures";

const DAN = x("U0DAN");
const GUEST = x("U0GUEST");
const PARTNER = x("U0PARTNER");
const GONE = x("U0GONE");
const BOT = x("U0BOT");

const person = (
  externalId: ExternalId,
  fields: {
    readonly orgExternalId?: ExternalId | null;
    readonly guest?: boolean;
    readonly deleted?: boolean;
    readonly kind?: "person" | "bot";
  } = {}
): ChatChange => ({
  _tag: "MemberUpserted",
  member: {
    externalId,
    orgExternalId: fields.orgExternalId ?? null,
    kind: fields.kind ?? "person",
    name: externalId.toLowerCase(),
    displayName: null,
    title: null,
    email: null,
    avatarUrl: null,
    avatarImages: [],
    timeZone: null,
    pronouns: null,
    fields: [],
    status: null,
    deleted: fields.deleted ?? false,
    guest: fields.guest ?? false,
    admin: false,
  },
});

const present = (
  conversationId: ExternalId,
  memberId: ExternalId,
  isPresent = true
): ChatChange => ({
  _tag: "ConversationMemberSet",
  conversationId,
  memberId,
  present: isPresent,
});

const idOf = (workspaceId: ChatWorkspaceId, externalId: ExternalId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [row] = await db
        .select({ id: chatConversation.id })
        .from(chatConversation)
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            eq(chatConversation.externalId, externalId)
          )
        );
      return toConversationId(row?.id);
    })
  );

const TestLive = RostersLive.pipe(Layer.provideMerge(ChatTestLive));

const PROJECT = x("G0PROJECT");
const OPEN = x("C0OPEN");

it.layer(TestLive)("Rosters.rosters", (it) => {
  it.effect("reads the members of a private channel", () =>
    Effect.gen(function* () {
      const seeded = yield* setUpWorkspace("rosters-initial");
      yield* seeded.apply([
        person(ME),
        person(MAYA, { orgExternalId: x("T0rosters-initial") }),
        conversation(PROJECT, { kind: "private" }),
        joined(PROJECT),
        present(PROJECT, ME),
        present(PROJECT, MAYA),
      ]);
      const id = yield* idOf(seeded.workspaceId, PROJECT);

      const snapshot = yield* (yield* Rosters).rosters(
        seeded.owner.organizationId,
        seeded.workspaceId,
        [id]
      );

      expect(snapshot.homeOrg).toBe("T0rosters-initial");
      expect(snapshot.places.get(id)).toEqual({
        conversationId: id,
        kind: "private",
        shared: "none",
        members: [
          { id: "U0MAYA", isGuest: false, orgExternalId: "T0rosters-initial" },
          { id: "U0ME", isGuest: false, orgExternalId: null },
        ],
      });
    })
  );

  it.effect("follows joins and leaves", () =>
    Effect.gen(function* () {
      const seeded = yield* setUpWorkspace("rosters-events");
      yield* seeded.apply([
        person(ME),
        person(MAYA),
        person(DAN),
        conversation(PROJECT, { kind: "private" }),
        joined(PROJECT),
        present(PROJECT, ME),
        present(PROJECT, MAYA),
      ]);
      const id = yield* idOf(seeded.workspaceId, PROJECT);
      const rosters = yield* Rosters;
      const ids = () =>
        Effect.map(
          rosters.rosters(seeded.owner.organizationId, seeded.workspaceId, [
            id,
          ]),
          (snapshot) =>
            snapshot.places.get(id)?.members.map((member) => member.id)
        );

      const initial = yield* ids();
      yield* seeded.apply([present(PROJECT, DAN)]);
      const afterJoin = yield* ids();
      yield* seeded.apply([present(PROJECT, MAYA, false)]);
      const afterLeave = yield* ids();

      expect([initial, afterJoin, afterLeave]).toEqual([
        ["U0MAYA", "U0ME"],
        ["U0DAN", "U0MAYA", "U0ME"],
        ["U0DAN", "U0ME"],
      ]);
    })
  );

  it.effect("drops members missing from a full replacement", () =>
    Effect.gen(function* () {
      const seeded = yield* setUpWorkspace("rosters-replace");
      yield* seeded.apply([
        person(ME),
        person(MAYA),
        person(DAN),
        conversation(PROJECT, { kind: "private" }),
        joined(PROJECT),
        present(PROJECT, ME),
        present(PROJECT, MAYA),
      ]);
      yield* seeded.apply([
        {
          _tag: "ConversationMembersSet",
          conversationId: PROJECT,
          memberIds: [ME, DAN],
        },
      ]);
      const id = yield* idOf(seeded.workspaceId, PROJECT);

      const snapshot = yield* (yield* Rosters).rosters(
        seeded.owner.organizationId,
        seeded.workspaceId,
        [id]
      );

      expect(snapshot.places.get(id)?.members.map(({ id: m }) => m)).toEqual([
        "U0DAN",
        "U0ME",
      ]);
    })
  );

  it.effect("flags guests and members of another org", () =>
    Effect.gen(function* () {
      const seeded = yield* setUpWorkspace("rosters-foreign");
      yield* seeded.apply([
        person(ME, { orgExternalId: x("T0rosters-foreign") }),
        person(GUEST, { guest: true, orgExternalId: x("T0rosters-foreign") }),
        person(PARTNER, { orgExternalId: x("T0PARTNER") }),
        conversation(OPEN, { shared: "external" }),
        joined(OPEN),
        present(OPEN, ME),
        present(OPEN, GUEST),
        present(OPEN, PARTNER),
      ]);
      const id = yield* idOf(seeded.workspaceId, OPEN);

      const snapshot = yield* (yield* Rosters).rosters(
        seeded.owner.organizationId,
        seeded.workspaceId,
        [id]
      );

      expect(snapshot.places.get(id)).toEqual({
        conversationId: id,
        kind: "channel",
        shared: "external",
        members: [
          { id: "U0GUEST", isGuest: true, orgExternalId: "T0rosters-foreign" },
          { id: "U0ME", isGuest: false, orgExternalId: "T0rosters-foreign" },
          { id: "U0PARTNER", isGuest: false, orgExternalId: "T0PARTNER" },
        ],
      });
    })
  );

  it.effect("leaves out deleted members and bots", () =>
    Effect.gen(function* () {
      const seeded = yield* setUpWorkspace("rosters-filtered");
      yield* seeded.apply([
        person(ME),
        person(GONE, { deleted: true }),
        person(BOT, { kind: "bot" }),
        conversation(PROJECT, { kind: "private" }),
        joined(PROJECT),
        present(PROJECT, ME),
        present(PROJECT, GONE),
        present(PROJECT, BOT),
      ]);
      const id = yield* idOf(seeded.workspaceId, PROJECT);

      const snapshot = yield* (yield* Rosters).rosters(
        seeded.owner.organizationId,
        seeded.workspaceId,
        [id]
      );

      expect(snapshot.places.get(id)?.members.map(({ id: m }) => m)).toEqual([
        "U0ME",
      ]);
    })
  );

  it.effect("never returns a conversation of another org or workspace", () =>
    Effect.gen(function* () {
      const home = yield* setUpWorkspace("rosters-home");
      const otherOrg = yield* setUpWorkspace("rosters-other-org");
      const otherWorkspace = yield* connectWorkspace(
        home.owner,
        "rosters-sibling"
      );
      const changes = [
        person(ME),
        conversation(PROJECT, { kind: "private" }),
        joined(PROJECT),
        present(PROJECT, ME),
      ];
      yield* home.apply(changes);
      yield* otherOrg.apply(changes);
      yield* otherWorkspace.apply(changes);
      const mine = yield* idOf(home.workspaceId, PROJECT);
      const foreignOrg = yield* idOf(otherOrg.workspaceId, PROJECT);
      const sibling = yield* idOf(otherWorkspace.workspaceId, PROJECT);

      const snapshot = yield* (yield* Rosters).rosters(
        home.owner.organizationId,
        home.workspaceId,
        [mine, foreignOrg, sibling]
      );

      expect([...snapshot.places.keys()]).toEqual([mine]);
    })
  );

  it.effect("refuses a workspace that belongs to another org", () =>
    Effect.gen(function* () {
      const home = yield* setUpWorkspace("rosters-owner");
      const stranger = yield* setUpWorkspace("rosters-stranger");
      yield* home.apply([
        person(ME),
        conversation(PROJECT, { kind: "private" }),
        joined(PROJECT),
        present(PROJECT, ME),
      ]);
      const id = yield* idOf(home.workspaceId, PROJECT);

      const exit = yield* Effect.exit(
        (yield* Rosters).rosters(
          stranger.owner.organizationId,
          home.workspaceId,
          [id]
        )
      );

      expect(Exit.isFailure(exit)).toBe(true);
    })
  );

  it.effect("omits unknown conversations and skips empty input", () =>
    Effect.gen(function* () {
      const seeded = yield* setUpWorkspace("rosters-unknown");
      const rosters = yield* Rosters;

      const unknown = yield* rosters.rosters(
        seeded.owner.organizationId,
        seeded.workspaceId,
        [toConversationId("chcv_missing")]
      );
      const empty = yield* rosters.rosters(
        seeded.owner.organizationId,
        seeded.workspaceId,
        []
      );

      expect([unknown.places.size, empty.places.size]).toEqual([0, 0]);
    })
  );
});
