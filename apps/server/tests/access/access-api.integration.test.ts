import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { contact } from "@avazal/db/schema";
import {
  type MailHintSignal,
  MailHints,
} from "@avazal/mail/services/threads/mail-hints";
import { ContactId } from "@avazal/schema/contacts/contacts";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { Chunk, Effect, Fiber, Option, Stream } from "effect";
import { type ApiCall, ApiHarness, apiClient } from "../api-client";
import { authSession, signUpAndOpen } from "../worker/worker-harness";

const EPOCH = new Date(0);

const signedUp = (email: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    const opened = yield* signUpAndOpen(session, email);
    if (Option.isNone(opened)) {
      return yield* Effect.die("no workspace opened");
    }
    return { session, home: opened.value, call: yield* apiClient(session) };
  });

const teammateOf = (owner: Member, email: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const { session, home, call } = yield* signedUp(email);
    yield* Effect.promise(() =>
      auth.api.addMember({
        body: {
          userId: home.userId,
          organizationId: owner.organizationId,
          role: "member",
        },
      })
    );
    yield* Effect.promise(() =>
      session.post("/api/auth/organization/set-active", {
        organizationId: owner.organizationId,
      })
    );
    return { userId: home.userId, call };
  });

const ownedContact = (owner: Member, slug: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(contact).values({
        id: `cnt_${slug}`,
        organizationId: owner.organizationId,
        userId: owner.userId,
        createdAt: EPOCH,
        updatedAt: EPOCH,
      })
    )
  ).pipe(
    Effect.as({ _tag: "Contact", id: ContactId.make(`cnt_${slug}`) } as const)
  );

const sharedSignals = (
  viewer: { readonly organizationId: string; readonly userId: string },
  n: number
) =>
  Effect.flatMap(MailHints, (hints) =>
    Effect.flatMap(hints.subscribe(viewer), (stream) =>
      Effect.fork(
        Stream.runCollect(
          stream.pipe(
            Stream.filter((signal) => signal._tag === "SharedChanged"),
            Stream.take(n)
          )
        ).pipe(Effect.map(Chunk.toReadonlyArray))
      )
    )
  );

const heard = <A>(signals: Fiber.Fiber<A>) =>
  Fiber.join(signals).pipe(Effect.timeoutOption("3 seconds"));

const share = (call: ApiCall, body: unknown) =>
  call("/v1/access/grants", { method: "POST", body: JSON.stringify(body) });

const grantsOf = (call: ApiCall, ref: { readonly id: string }) =>
  call(`/v1/access/grants?kind=Contact&id=${ref.id}`);

const revoke = (call: ApiCall, grantId: string) =>
  call(`/v1/access/grants/${grantId}`, { method: "DELETE" });

it.live(ApiHarness, 60_000)("access api", (it) => {
  it.effect(
    "a teammate given a contact reads it at that level, can't reshare or revoke, and is told when it is taken away",
    () =>
      Effect.gen(function* () {
        const owner = yield* signedUp("owner@share-flow.test");
        const mate = yield* teammateOf(owner.home, "mate@share-flow.test");
        const ref = yield* ownedContact(owner.home, "share_flow");
        const mateSignals = yield* sharedSignals(
          { organizationId: owner.home.organizationId, userId: mate.userId },
          3
        );
        const ownerSignals = yield* sharedSignals(owner.home, 3);
        const toMate = { _tag: "Person", userId: mate.userId };

        const first = yield* share(owner.call, {
          ref,
          to: toMate,
          level: "view",
          card: false,
        });
        const again = yield* share(owner.call, {
          ref,
          to: toMate,
          level: "reply",
          card: false,
        });
        const mateList = yield* grantsOf(mate.call, ref);
        const ownerList = yield* grantsOf(owner.call, ref);
        const reshared = yield* share(mate.call, {
          ref,
          to: { _tag: "Organization" },
          level: "view",
          card: false,
        });
        const mateRevoke = yield* revoke(mate.call, first.body.id);
        const revoked = yield* revoke(owner.call, first.body.id);
        const afterRevoke = yield* grantsOf(mate.call, ref);
        const revokedTwice = yield* revoke(owner.call, first.body.id);

        expect(first.status).toBe(200);
        expect(first.body).toMatchObject({
          ref,
          level: "view",
          to: {
            _tag: "Person",
            userId: mate.userId,
            email: "mate@share-flow.test",
          },
          sharedBy: { userId: owner.home.userId },
          card: null,
        });
        expect([again.status, again.body.id, again.body.level]).toEqual([
          200,
          first.body.id,
          "reply",
        ]);
        expect([mateList.status, mateList.body.access]).toEqual([
          200,
          { level: "reply", canShare: false },
        ]);
        expect(mateList.body.grants).toHaveLength(1);
        expect(ownerList.body.access).toEqual({
          level: "manage",
          canShare: true,
        });
        expect({
          reshared: reshared.status,
          mateRevoke: mateRevoke.status,
          revoked: revoked.status,
          afterRevoke: afterRevoke.status,
          revokedTwice: revokedTwice.status,
        }).toEqual({
          reshared: 403,
          mateRevoke: 403,
          revoked: 204,
          afterRevoke: 404,
          revokedTwice: 404,
        });
        const changed: MailHintSignal = { _tag: "SharedChanged", ref };
        expect(yield* heard(mateSignals)).toEqual(
          Option.some([changed, changed, changed])
        );
        expect(yield* heard(ownerSignals)).toEqual(
          Option.some([changed, changed, changed])
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "another organization can't list, share or revoke the object, and hears nothing about it",
    () =>
      Effect.gen(function* () {
        const owner = yield* signedUp("owner@share-isolation.test");
        const outsider = yield* signedUp("out@share-isolation.test");
        const mate = yield* teammateOf(owner.home, "mate@share-isolation.test");
        const ref = yield* ownedContact(owner.home, "share_isolation");
        const outsiderSignals = yield* sharedSignals(outsider.home, 1);
        const granted = yield* share(owner.call, {
          ref,
          to: { _tag: "Person", userId: mate.userId },
          level: "view",
          card: false,
        });

        const listed = yield* grantsOf(outsider.call, ref);
        const shared = yield* share(outsider.call, {
          ref,
          to: { _tag: "Organization" },
          level: "view",
          card: false,
        });
        const revoked = yield* revoke(outsider.call, granted.body.id);
        const intoOtherOrg = yield* share(owner.call, {
          ref,
          to: { _tag: "Person", userId: outsider.home.userId },
          level: "view",
          card: false,
        });
        const toSelf = yield* share(owner.call, {
          ref,
          to: { _tag: "Person", userId: owner.home.userId },
          level: "view",
          card: false,
        });

        expect({
          listed: listed.status,
          shared: shared.status,
          revoked: revoked.status,
          intoOtherOrg: intoOtherOrg.status,
          toSelf: toSelf.status,
        }).toEqual({
          listed: 404,
          shared: 404,
          revoked: 404,
          intoOtherOrg: 400,
          toSelf: 400,
        });
        expect(yield* heard(outsiderSignals)).toEqual(Option.none());
        expect((yield* grantsOf(owner.call, ref)).body.grants).toHaveLength(1);
      }).pipe(Effect.scoped)
  );

  it.effect("sharing changes are rate limited per member", () =>
    Effect.gen(function* () {
      const owner = yield* signedUp("owner@share-limit.test");
      const mate = yield* teammateOf(owner.home, "mate@share-limit.test");
      const ref = yield* ownedContact(owner.home, "share_limit");
      const body = {
        ref,
        to: { _tag: "Person", userId: mate.userId },
        level: "view",
        card: false,
      };

      const responses = yield* Effect.forEach(Array.from({ length: 34 }), () =>
        share(owner.call, body)
      );
      const statuses = responses.map(({ status }) => status);
      const limited = responses.find(({ status }) => status === 429);

      expect(statuses.slice(0, 30)).toEqual(
        Array.from({ length: 30 }, () => 200)
      );
      expect(limited?.body).toMatchObject({ _tag: "RateLimited" });
      expect(limited?.body.retryAfterSeconds).toBeGreaterThanOrEqual(1);
      expect((yield* grantsOf(mate.call, ref)).status).toBe(200);
    }).pipe(Effect.scoped)
  );
});
