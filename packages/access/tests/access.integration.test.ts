import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { Level } from "@avazal/schema/access/level";
import type { GuardedKind } from "@avazal/schema/access/object-ref";
import { toConversationId } from "@avazal/schema/chat/ids";
import type { Principal } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { type SQLWrapper, sql } from "drizzle-orm";
import { Effect, Either, Layer, Option } from "effect";
import { Access, AccessLive } from "../src/access";
import { GrantLevels, NoGrantsLive } from "../src/grant-levels";
import {
  ObjectPolicies,
  type ObjectPolicy,
  type Policies,
} from "../src/policy";
import {
  agentOf,
  guestOf,
  memberOf,
  ORG,
  OTHER_ORG,
  removeMember,
  seedMembers,
} from "./principals";

const OWNER = memberOf("usr_owner");
const PEER = memberOf("usr_peer");
const ADMIN = memberOf("usr_admin", "admin");
const GUEST = guestOf("usr_guest");
const ELSEWHERE = memberOf("usr_owner", "owner", OTHER_ORG);
const LEAVER = memberOf("usr_leaver");
const LEAVER_THREAD = "mthr_usr_leaver" as const;

const OWN_THREAD = "mthr_usr_owner" as const;
const GONE_THREAD = "mthr_gone_usr_owner" as const;
const UNKNOWN_THREAD = "mthr_nobody" as const;
const JOINED = toConversationId("chcv_joined");
const PUBLIC = toConversationId("chcv_public");
const SHARED = toConversationId("chcv_shared");

const isGone = (id: SQLWrapper) => sql`${id} like 'mthr_gone%'`;
const nothing = {
  live: () => sql`true`,
  native: () => ({}),
  organization: () => sql`${ORG}::text`,
};

const mail: ObjectPolicy<"MailThread"> = {
  live: (id) => sql`not ${isGone(id)}`,
  native: (member, id) => ({
    manage: sql`${id} in (${`mthr_${member.userId}`}, ${`mthr_gone_${member.userId}`}) and not ${isGone(id)}`,
  }),
  organization: () => sql`${ORG}::text`,
};

const chat: ObjectPolicy<"ChatConversation"> = {
  live: () => sql`true`,
  native: (member, id) => ({
    reply: sql`${id} = ${JOINED} and ${member.userId} = 'usr_owner'`,
    view: sql`${id} = ${PUBLIC}`,
  }),
  organization: () => sql`${ORG}::text`,
};

const policies: Policies = {
  MailThread: mail,
  ChatConversation: chat,
  Contact: nothing,
  CalendarEvent: nothing,
};

const granted: readonly {
  readonly userId: string;
  readonly kind: GuardedKind;
  readonly id: string;
  readonly level: Level;
}[] = [
  { userId: "usr_owner", kind: "MailThread", id: OWN_THREAD, level: "view" },
  { userId: "usr_peer", kind: "MailThread", id: OWN_THREAD, level: "reply" },
  { userId: "usr_peer", kind: "MailThread", id: GONE_THREAD, level: "manage" },
  { userId: "usr_peer", kind: "ChatConversation", id: PUBLIC, level: "reply" },
  {
    userId: "usr_guest",
    kind: "ChatConversation",
    id: SHARED,
    level: "manage",
  },
  { userId: "usr_guest", kind: "MailThread", id: OWN_THREAD, level: "view" },
];

const FakeGrants = Layer.succeed(GrantLevels, {
  level: (principal: Principal, kind: GuardedKind, id: SQLWrapper) => {
    const branches = granted
      .filter((g) => g.userId === principal.userId && g.kind === kind)
      .map((g) => sql`when ${id} = ${g.id} then ${g.level}`);
    return branches.length === 0
      ? sql`null::text`
      : sql`case ${sql.join(branches, sql` `)} end`;
  },
});

const Seeded = Layer.effectDiscard(
  seedMembers([OWNER, PEER, ADMIN, ELSEWHERE, LEAVER])
).pipe(Layer.provideMerge(TestDatabase));

const layerWith = (grants: Layer.Layer<GrantLevels>) =>
  AccessLive.pipe(
    Layer.provide(Layer.succeed(ObjectPolicies, policies)),
    Layer.provide(grants),
    Layer.provideMerge(Seeded)
  );

const visibleThreads = (
  principal: typeof OWNER,
  ids: readonly string[] = [OWN_THREAD, GONE_THREAD, UNKNOWN_THREAD]
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const access = yield* Access;
    const list = sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `
    );
    const { rows } = yield* Effect.promise(() =>
      db.execute<{ id: string }>(
        sql`select refs.id from unnest(array[${list}]::text[]) as refs(id) where ${access.where(principal, "MailThread", sql`refs.id`)} order by refs.id`
      )
    );
    return rows.map((row) => row.id);
  });

it.layer(layerWith(FakeGrants))("Access with grants", (test) => {
  test.effect("native and grants: the highest wins", () =>
    Effect.gen(function* () {
      const access = yield* Access;
      expect(
        yield* access.level(OWNER, { _tag: "MailThread", id: OWN_THREAD })
      ).toEqual(Option.some("manage"));
      expect(
        yield* access.level(PEER, { _tag: "MailThread", id: OWN_THREAD })
      ).toEqual(Option.some("reply"));
      expect(
        yield* access.level(PEER, { _tag: "ChatConversation", id: PUBLIC })
      ).toEqual(Option.some("reply"));
      expect(
        yield* access.level(OWNER, { _tag: "ChatConversation", id: PUBLIC })
      ).toEqual(Option.some("view"));
    })
  );

  test.effect("a grant on an object that is no longer live gives nothing", () =>
    Effect.gen(function* () {
      const access = yield* Access;
      expect(
        yield* access.level(PEER, { _tag: "MailThread", id: GONE_THREAD })
      ).toEqual(Option.none());
      expect(
        yield* access.level(OWNER, { _tag: "MailThread", id: GONE_THREAD })
      ).toEqual(Option.none());
    })
  );

  test.effect("an agent is capped by its member's level and its scopes", () =>
    Effect.gen(function* () {
      const access = yield* Access;
      const reader = agentOf("usr_owner", ["messages:read"]);
      expect(
        yield* access.level(reader, { _tag: "MailThread", id: OWN_THREAD })
      ).toEqual(Option.some("view"));
      expect(
        yield* access.level(reader, { _tag: "ChatConversation", id: JOINED })
      ).toEqual(Option.some("view"));
      const replied = yield* Effect.either(
        access.require(reader, "reply", { _tag: "MailThread", id: OWN_THREAD })
      );
      expect(Either.getLeft(replied).pipe(Option.map((e) => e._tag))).toEqual(
        Option.some("NotPermitted")
      );
      const peerAgent = agentOf("usr_peer", [
        "messages:read",
        "messages:write",
      ]);
      expect(
        yield* access.level(peerAgent, { _tag: "MailThread", id: OWN_THREAD })
      ).toEqual(Option.some("reply"));
    })
  );

  test.effect("a guest gets only grants, never native, and never manage", () =>
    Effect.gen(function* () {
      const access = yield* Access;
      expect(
        yield* access.level(GUEST, { _tag: "ChatConversation", id: SHARED })
      ).toEqual(Option.some("reply"));
      expect(
        yield* access.level(GUEST, { _tag: "ChatConversation", id: PUBLIC })
      ).toEqual(Option.none());
      expect(
        yield* access.level(guestOf("usr_owner"), {
          _tag: "MailThread",
          id: OWN_THREAD,
        })
      ).toEqual(Option.some("view"));
      expect(
        yield* access.level(guestOf("usr_owner"), {
          _tag: "ChatConversation",
          id: JOINED,
        })
      ).toEqual(Option.none());
    })
  );

  test.effect(
    "require: NotVisible when unseen, NotPermitted when seen but too low",
    () =>
      Effect.gen(function* () {
        const access = yield* Access;
        const unseen = yield* Effect.either(
          access.require(PEER, "read", {
            _tag: "MailThread",
            id: UNKNOWN_THREAD,
          })
        );
        expect(Either.getLeft(unseen)).toEqual(
          Option.some(
            expect.objectContaining({ _tag: "NotVisible", kind: "MailThread" })
          )
        );
        const low = yield* Effect.either(
          access.require(PEER, "share", { _tag: "MailThread", id: OWN_THREAD })
        );
        expect(Either.getLeft(low).pipe(Option.map((e) => e._tag))).toEqual(
          Option.some("NotPermitted")
        );
        expect(
          yield* access.require(PEER, "reply", {
            _tag: "MailThread",
            id: OWN_THREAD,
          })
        ).toBe("reply");
        expect(
          yield* access.require(OWNER, "share", {
            _tag: "MailThread",
            id: OWN_THREAD,
          })
        ).toBe("manage");
      })
  );

  test.effect("levels batches and leaves out what can't be seen", () =>
    Effect.gen(function* () {
      const access = yield* Access;
      const found = yield* access.levels(PEER, "MailThread", [
        OWN_THREAD,
        GONE_THREAD,
        UNKNOWN_THREAD,
      ]);
      expect([...found]).toEqual([[OWN_THREAD, "reply"]]);
      expect((yield* access.levels(PEER, "MailThread", [])).size).toBe(0);
    })
  );

  test.effect("where selects native and live granted rows only", () =>
    Effect.gen(function* () {
      expect(yield* visibleThreads(OWNER)).toEqual([OWN_THREAD]);
      expect(yield* visibleThreads(PEER)).toEqual([OWN_THREAD]);
      expect(yield* visibleThreads(memberOf("usr_stranger"))).toEqual([]);
      expect(
        yield* visibleThreads(agentOf("usr_owner", ["events:read"]))
      ).toEqual([]);
    })
  );

  test.effect(
    "another org's member gets no native level on a colliding id, but its grants apply",
    () =>
      Effect.gen(function* () {
        const access = yield* Access;
        expect(
          yield* access.level(ELSEWHERE, { _tag: "MailThread", id: OWN_THREAD })
        ).toEqual(Option.some("view"));
        expect(
          yield* access.level(ELSEWHERE, {
            _tag: "ChatConversation",
            id: JOINED,
          })
        ).toEqual(Option.none());
        expect(yield* visibleThreads(ELSEWHERE)).toEqual([OWN_THREAD]);
      })
  );

  test.effect("permit follows the role table", () =>
    Effect.gen(function* () {
      const access = yield* Access;
      const denied = yield* Effect.either(
        access.permit(PEER, { billing: ["read"] })
      );
      expect(Either.isLeft(denied)).toBe(true);
      yield* access.permit(ADMIN, { billing: ["read"] });
      yield* access.permit(PEER, { share: ["shareOrgWide"] });
    })
  );
});

it.layer(layerWith(NoGrantsLive))("Access without grants", (test) => {
  test.effect("only native access counts", () =>
    Effect.gen(function* () {
      const access = yield* Access;
      expect(
        yield* access.level(PEER, { _tag: "MailThread", id: OWN_THREAD })
      ).toEqual(Option.none());
      expect(
        yield* access.level(OWNER, { _tag: "MailThread", id: OWN_THREAD })
      ).toEqual(Option.some("manage"));
      expect(yield* visibleThreads(PEER)).toEqual([]);
    })
  );

  test.effect("a removed member keeps no native level", () =>
    Effect.gen(function* () {
      const access = yield* Access;
      const thread = { _tag: "MailThread", id: LEAVER_THREAD } as const;
      expect(yield* access.level(LEAVER, thread)).toEqual(
        Option.some("manage")
      );
      expect(yield* visibleThreads(LEAVER, [LEAVER_THREAD])).toEqual([
        LEAVER_THREAD,
      ]);
      yield* removeMember(LEAVER);
      expect(yield* access.level(LEAVER, thread)).toEqual(Option.none());
      expect(yield* visibleThreads(LEAVER, [LEAVER_THREAD])).toEqual([]);
    })
  );

  test.effect("a member of another org gets nothing on a colliding id", () =>
    Effect.gen(function* () {
      const access = yield* Access;
      expect(
        yield* access.level(ELSEWHERE, { _tag: "MailThread", id: OWN_THREAD })
      ).toEqual(Option.none());
      expect(
        yield* access.level(ELSEWHERE, {
          _tag: "ChatConversation",
          id: PUBLIC,
        })
      ).toEqual(Option.none());
      expect(yield* visibleThreads(ELSEWHERE)).toEqual([]);
    })
  );
});
