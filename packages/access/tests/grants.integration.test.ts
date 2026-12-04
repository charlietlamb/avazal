import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { accessGrant } from "@avazal/db/schema";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { Level } from "@avazal/schema/access/level";
import type { Grantee, ShareableRef } from "@avazal/schema/access/object-ref";
import type { ContactId } from "@avazal/schema/contacts/contacts";
import type { Member, Principal } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { Access, AccessLive } from "../src/access";
import { AccessLog, AccessLogLive } from "../src/access-log";
import { GrantLevelsLive } from "../src/grant-levels";
import { Grants, grantsLayer } from "../src/grants";
import { ObjectPolicies } from "../src/policy";
import {
  contactPolicies,
  leaveChannel,
  revokeChatAccount,
  seedChannel,
  seedContact,
} from "./grant-fixtures";
import {
  agentOf,
  guestOf,
  memberOf,
  OTHER_ORG,
  removeMember,
  seedMembers,
} from "./principals";

const OWNER = memberOf("usr_gowner");
const PEER = memberOf("usr_gpeer");
const MATE = memberOf("usr_gmate");
const LEAVER = memberOf("usr_gleaver");
const FOURTH = memberOf("usr_gfourth");
const OUTSIDER = memberOf("usr_goutsider", "owner", OTHER_ORG);
const PEER_ELSEWHERE = memberOf("usr_gpeer", "member", OTHER_ORG);

const MAX_LIVE = 3;

const Seeded = Layer.effectDiscard(
  seedMembers([OWNER, PEER, MATE, LEAVER, FOURTH, OUTSIDER, PEER_ELSEWHERE])
).pipe(Layer.provideMerge(TestDatabase));

const Live = grantsLayer({ maxLiveGrants: MAX_LIVE }).pipe(
  Layer.provideMerge(AccessLive),
  Layer.provideMerge(AccessLogLive),
  Layer.provide(GrantLevelsLive),
  Layer.provide(Layer.succeed(ObjectPolicies, contactPolicies)),
  Layer.provideMerge(Seeded)
);

const person = (one: Member): Grantee => ({
  _tag: "Person",
  userId: one.userId,
});
const ORG_WIDE: Grantee = { _tag: "Organization" };
const refOf = (id: ContactId): ShareableRef => ({ _tag: "Contact", id });

const levelOf = (principal: Principal, id: ContactId) =>
  Effect.flatMap(Access, (access) => access.level(principal, refOf(id)));

const expectLevel = (
  principal: Principal,
  id: ContactId,
  level: Level | undefined
) =>
  levelOf(principal, id).pipe(
    Effect.map((found) => expect(Option.getOrUndefined(found)).toBe(level))
  );

const share = (by: Member, id: ContactId, to: Grantee, level: Level) =>
  Effect.flatMap(Grants, (grants) => grants.share(by, refOf(id), to, level));

const failureOf = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.flip,
    Effect.map((error) => error._tag)
  );

it.live(Live, 60_000)("grants", (test) => {
  test.effect(
    "a person grant gives the grantee its level and the owner keeps manage",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "person");
        yield* expectLevel(PEER, id, undefined);
        const grant = yield* share(OWNER, id, person(PEER), "view");
        expect(grant.id.startsWith("grt_")).toBe(true);
        expect(grant.to).toEqual(person(PEER));
        expect(grant.grantedBy).toBe(OWNER.userId);
        yield* expectLevel(PEER, id, "view");
        yield* expectLevel(MATE, id, undefined);
        yield* expectLevel(OWNER, id, "manage");
      })
  );

  test.effect(
    "re-sharing upserts the live slot: same grant id, new level, one row",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "reshare");
        const first = yield* share(OWNER, id, person(PEER), "view");
        const again = yield* share(OWNER, id, person(PEER), "reply");
        expect(again.id).toBe(first.id);
        expect(again.level).toBe("reply");
        const db = yield* Database;
        const rows = yield* Effect.promise(() =>
          db.select().from(accessGrant).where(eq(accessGrant.contactId, id))
        );
        expect(rows).toHaveLength(1);
        yield* expectLevel(PEER, id, "reply");
      })
  );

  test.effect(
    "an org-wide grant reaches live members only: not another org's member with the same user, not a removed member",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "orgwide");
        yield* share(OWNER, id, ORG_WIDE, "view");
        yield* expectLevel(MATE, id, "view");
        yield* expectLevel(PEER_ELSEWHERE, id, undefined);
        yield* expectLevel(OUTSIDER, id, undefined);
        yield* expectLevel(LEAVER, id, "view");
        yield* removeMember(LEAVER);
        yield* expectLevel(LEAVER, id, undefined);
      })
  );

  test.effect(
    "a channel grant reaches a joined live account and stops when it leaves or the account is revoked",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "channel");
        const channel = yield* seedChannel(OWNER.organizationId, "gchan", [
          PEER,
          MATE,
        ]);
        yield* share(
          OWNER,
          id,
          { _tag: "Conversation", conversationId: channel },
          "reply"
        );
        yield* expectLevel(PEER, id, "reply");
        yield* expectLevel(MATE, id, "reply");
        yield* expectLevel(OUTSIDER, id, undefined);
        yield* leaveChannel(PEER, "gchan", channel);
        yield* expectLevel(PEER, id, undefined);
        yield* revokeChatAccount(MATE, "gchan");
        yield* expectLevel(MATE, id, undefined);
      })
  );

  test.effect(
    "the highest live grant wins and a revoked one gives nothing",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "highest");
        yield* share(OWNER, id, person(PEER), "view");
        const wide = yield* share(OWNER, id, ORG_WIDE, "reply");
        yield* expectLevel(PEER, id, "reply");
        const grants = yield* Grants;
        yield* grants.revoke(OWNER, wide.id);
        yield* expectLevel(PEER, id, "view");
        yield* expectLevel(MATE, id, undefined);
      })
  );

  test.effect(
    "a guest and an agent without the kind's scope get nothing from a grant",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "guestagent");
        yield* share(OWNER, id, person(PEER), "manage");
        yield* expectLevel(guestOf(PEER.userId), id, undefined);
        yield* expectLevel(
          agentOf(PEER.userId, ["messages:read"]),
          id,
          undefined
        );
        yield* expectLevel(agentOf(PEER.userId, ["people:read"]), id, "view");
      })
  );

  test.effect(
    "sharing needs manage: a view grantee is NotPermitted, a stranger NotVisible",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "needsmanage");
        yield* share(OWNER, id, person(PEER), "view");
        expect(yield* failureOf(share(PEER, id, person(MATE), "view"))).toBe(
          "NotPermitted"
        );
        expect(yield* failureOf(share(MATE, id, person(PEER), "manage"))).toBe(
          "NotVisible"
        );
        expect(
          yield* failureOf(share(OUTSIDER, id, person(OUTSIDER), "view"))
        ).toBe("NotVisible");
        yield* expectLevel(MATE, id, undefined);
      })
  );

  test.effect(
    "a manage grantee can share onwards, and the grant records who shared",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "onwards");
        yield* share(OWNER, id, person(PEER), "manage");
        const onward = yield* share(PEER, id, person(MATE), "view");
        expect(onward.grantedBy).toBe(PEER.userId);
        yield* expectLevel(MATE, id, "view");
      })
  );

  test.effect(
    "InvalidGrantee: someone outside the org, a removed member, yourself, another org's channel",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "invalid");
        const leaver = memberOf("usr_gleaver2");
        yield* seedMembers([leaver]);
        yield* removeMember(leaver);
        const foreign = yield* seedChannel(
          OUTSIDER.organizationId,
          "gforeign",
          [OUTSIDER]
        );
        for (const to of [
          person(OUTSIDER),
          person(leaver),
          person(OWNER),
          { _tag: "Conversation", conversationId: foreign } as const,
        ]) {
          expect(yield* failureOf(share(OWNER, id, to, "view"))).toBe(
            "InvalidGrantee"
          );
        }
        const grants = yield* Grants;
        expect((yield* grants.list(OWNER, refOf(id))).grants).toEqual([]);
      })
  );

  test.effect(
    "revoking: a stranger and an unknown or revoked id get GrantNotFound, a view grantee NotPermitted",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "revoking");
        const grants = yield* Grants;
        const grant = yield* share(OWNER, id, person(PEER), "view");
        expect(yield* failureOf(grants.revoke(MATE, grant.id))).toBe(
          "GrantNotFound"
        );
        expect(yield* failureOf(grants.revoke(OUTSIDER, grant.id))).toBe(
          "GrantNotFound"
        );
        expect(yield* failureOf(grants.revoke(PEER, grant.id))).toBe(
          "NotPermitted"
        );
        expect(yield* failureOf(grants.revoke(OWNER, "grt_nothing"))).toBe(
          "GrantNotFound"
        );
        yield* grants.revoke(OWNER, grant.id);
        yield* expectLevel(PEER, id, undefined);
        expect(yield* failureOf(grants.revoke(OWNER, grant.id))).toBe(
          "GrantNotFound"
        );
      })
  );

  test.effect(
    "the live-grant cap refuses a new grantee but lets an existing slot change level",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "cap");
        yield* share(OWNER, id, person(PEER), "view");
        yield* share(OWNER, id, person(MATE), "view");
        yield* share(OWNER, id, ORG_WIDE, "view");
        expect(yield* failureOf(share(OWNER, id, person(FOURTH), "view"))).toBe(
          "GrantLimit"
        );
        const changed = yield* share(OWNER, id, person(MATE), "reply");
        expect(changed.level).toBe("reply");
      })
  );

  test.effect(
    "list gives the viewer's level and the live grants, and NotVisible to a stranger",
    () =>
      Effect.gen(function* () {
        const id = yield* seedContact(OWNER, "listing");
        const grants = yield* Grants;
        const kept = yield* share(OWNER, id, person(PEER), "view");
        const gone = yield* share(OWNER, id, ORG_WIDE, "view");
        yield* grants.revoke(OWNER, gone.id);
        const listed = yield* grants.list(PEER, refOf(id));
        expect(listed.level).toBe("view");
        expect(listed.grants.map((grant) => grant.id)).toEqual([kept.id]);
        expect(yield* failureOf(grants.list(MATE, refOf(id)))).toBe(
          "NotVisible"
        );
      })
  );

  test.effect("grants and revokes are written to the access log", () =>
    Effect.gen(function* () {
      const id = yield* seedContact(OWNER, "logged");
      const grants = yield* Grants;
      const grant = yield* share(OWNER, id, person(PEER), "view");
      yield* grants.revoke(OWNER, grant.id);
      const log = yield* AccessLog;
      const history = yield* log.history(OWNER.organizationId, id);
      expect(
        history
          .map((event) => [event.action, event.grantId, event.actorUserId])
          .toSorted()
      ).toEqual([
        ["granted", grant.id, OWNER.userId],
        ["revoked", grant.id, OWNER.userId],
      ]);
    })
  );
});
