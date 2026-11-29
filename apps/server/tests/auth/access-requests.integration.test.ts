import { expect } from "bun:test";
import { SLACK_SIGNIN_PROVIDER_ID } from "@avazal/auth/connections/chat-providers";
import { Database } from "@avazal/db/client";
import { accessRequest, account, member, user } from "@avazal/db/schema";
import {
  ACCESS_REQUESTS_PATH,
  MY_ACCESS_REQUEST_PATH,
  PendingAuthentication,
} from "@avazal/schema/access/requests";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { UserId } from "@avazal/schema/principal";
import { signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { AccessApprovals } from "../../src/billing/access-approvals";
import {
  AccessRequests,
  AccessRequestsLive,
} from "../../src/billing/access-requests";
import { ApiHarness, apiClient } from "../api-client";
import { waitlist } from "../test-billing";
import { authSession } from "../worker/worker-harness";
import { fakeAutumn, featuresOf } from "./autumn-approvals";

const signedUp = (email: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const browser = yield* authSession;
    yield* signUp(browser, email);
    const [found] = yield* Effect.promise(() =>
      db.select({ id: user.id }).from(user).where(eq(user.email, email))
    );
    return {
      call: yield* apiClient(browser),
      userId: Schema.decodeSync(UserId)(found?.id ?? ""),
    };
  });

const waitlisted = (email: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const signed = yield* signedUp(email);
    yield* signed.call("/v1/org/settings");
    const [home] = yield* Effect.promise(() =>
      db
        .select({ organizationId: member.organizationId })
        .from(member)
        .where(eq(member.userId, signed.userId))
    );
    const organizationId = home?.organizationId ?? "missing";
    yield* waitlist(organizationId);
    return { ...signed, organizationId };
  });

const slackGuest = (email: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const signed = yield* signedUp(email);
    yield* Effect.promise(() =>
      db
        .update(account)
        .set({
          providerId: SLACK_SIGNIN_PROVIDER_ID,
          accountId: `U_${signed.userId}`,
        })
        .where(eq(account.userId, signed.userId))
    );
    return signed;
  });

const requestRows = (userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select().from(accessRequest).where(eq(accessRequest.userId, userId))
    )
  );

const post = (body: unknown) => ({
  method: "POST",
  body: JSON.stringify(body),
});

it.live(ApiHarness, 60_000)("access requests", (it) => {
  it.effect("RA-09 a waitlisted member reaches only the request routes", () =>
    Effect.gen(function* () {
      const { call } = yield* waitlisted("ra09@waitlist.test");

      const settings = yield* call("/v1/org/settings");
      const none = yield* call(MY_ACCESS_REQUEST_PATH);
      const sent = yield* call(
        ACCESS_REQUESTS_PATH,
        post({ email: "ra09@waitlist.test" })
      );
      const mine = yield* call(MY_ACCESS_REQUEST_PATH);

      expect([settings.status, settings.body._tag]).toEqual([
        403,
        "AccessPending",
      ]);
      expect([none.status, none.body]).toEqual([200, null]);
      expect([sent.status, sent.body.status]).toEqual([200, "pending"]);
      expect(mine.body).toEqual(sent.body);
    }).pipe(Effect.scoped)
  );

  it.effect("RA-09 the request routes still need a session", () =>
    Effect.gen(function* () {
      const call = yield* apiClient({ jar: { header: () => "" } });
      expect((yield* call(MY_ACCESS_REQUEST_PATH)).status).toBe(401);
      expect(
        (yield* call(ACCESS_REQUESTS_PATH, post({ email: "a@b.test" }))).status
      ).toBe(401);
    }).pipe(Effect.scoped)
  );

  it.effect("RA-09 no group but access requests lets AccessPending in", () =>
    Effect.sync(() => {
      const pendingGroups = Object.values(AvazalApi.groups)
        .filter((group) =>
          [...group.middlewares].some(
            (tag) => tag.key === PendingAuthentication.key
          )
        )
        .map((group) => group.identifier);
      expect(pendingGroups).toEqual(["accessRequests"]);
    })
  );

  it.effect("RA-01 a second request updates the first", () =>
    Effect.gen(function* () {
      const { call, userId } = yield* waitlisted("ra01@waitlist.test");

      const first = yield* call(
        ACCESS_REQUESTS_PATH,
        post({ email: "ra01@waitlist.test" })
      );
      const second = yield* call(
        ACCESS_REQUESTS_PATH,
        post({ email: "ra01+work@waitlist.test" })
      );

      expect(second.body.id).toBe(first.body.id);
      expect((yield* requestRows(userId)).map(({ email }) => email)).toEqual([
        "ra01+work@waitlist.test",
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect("RA-02 concurrent requests make one row", () =>
    Effect.gen(function* () {
      const { call, userId } = yield* waitlisted("ra02@waitlist.test");

      const replies = yield* Effect.all(
        Array.from({ length: 8 }, (_, index) =>
          call(
            ACCESS_REQUESTS_PATH,
            post({ email: `ra02+${index}@waitlist.test` })
          )
        ),
        { concurrency: "unbounded" }
      );

      expect(new Set(replies.map(({ status }) => status))).toEqual(
        new Set([200])
      );
      expect(new Set(replies.map(({ body }) => body.id)).size).toBe(1);
      expect(yield* requestRows(userId)).toHaveLength(1);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "RA-04 a referral from the requester themselves, by id or by email, or from an id that doesn't exist is stored but not credited",
    () =>
      Effect.gen(function* () {
        const self = yield* waitlisted("ra04@waitlist.test");
        const sameEmail = yield* waitlisted("ra04b@waitlist.test");
        const stranger = yield* waitlisted("ra04c@waitlist.test");
        const referrer = yield* signedUp("ra04-referrer@elsewhere.test");

        const own = yield* self.call(
          ACCESS_REQUESTS_PATH,
          post({
            email: "ra04@waitlist.test",
            referrerUserId: self.userId,
            sourceObjectId: "lst_F0SELF",
          })
        );
        const ownEmail = yield* sameEmail.call(
          ACCESS_REQUESTS_PATH,
          post({
            email: " RA04-Referrer@Elsewhere.TEST ",
            referrerUserId: referrer.userId,
          })
        );
        const forged = yield* stranger.call(
          ACCESS_REQUESTS_PATH,
          post({ email: "ra04c@waitlist.test", referrerUserId: "user_forged" })
        );

        expect([own.status, ownEmail.status, forged.status]).toEqual([
          200, 200, 200,
        ]);
        expect(own.body.sourceObjectId).toBe("lst_F0SELF");
        expect([
          own.body.referrerUserId,
          ownEmail.body.referrerUserId,
          forged.body.referrerUserId,
        ]).toEqual([undefined, undefined, undefined]);
        const stored = yield* Effect.forEach(
          [self, sameEmail, stranger],
          ({ userId }) => requestRows(userId)
        );
        expect(
          stored.map((rows) => rows.map(({ referrerUserId }) => referrerUserId))
        ).toEqual([[null], [null], [null]]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "RA-05 a source object is kept as an opaque id and nothing about it comes back",
    () =>
      Effect.gen(function* () {
        const referrer = yield* signedUp("ra05-referrer@elsewhere.test");
        const { call } = yield* waitlisted("ra05@waitlist.test");

        const sent = yield* call(
          ACCESS_REQUESTS_PATH,
          post({
            email: "ra05@waitlist.test",
            referrerUserId: referrer.userId,
            sourceObjectId: "tsk_F0PRIVATE.Rec0SECRET",
          })
        );

        expect(Object.keys(sent.body).sort()).toEqual([
          "createdAt",
          "email",
          "id",
          "referrerUserId",
          "sourceObjectId",
          "status",
        ]);
        expect(sent.body.sourceObjectId).toBe("tsk_F0PRIVATE.Rec0SECRET");
      }).pipe(Effect.scoped)
  );

  it.effect("RA-07 approving a request twice grants and reviews once", () =>
    Effect.gen(function* () {
      const { call, organizationId } = yield* waitlisted("ra07@waitlist.test");
      const sent = yield* call(
        ACCESS_REQUESTS_PATH,
        post({ email: "ra07@waitlist.test" })
      );
      const { autumn, approvals } = fakeAutumn();

      const [first, second, pending] = yield* Effect.flatMap(
        AccessApprovals,
        (service) =>
          Effect.all([
            service.approveRequest(sent.body.id, []),
            service.approveRequest(sent.body.id, []),
            service.review(),
          ])
      ).pipe(Effect.provide(approvals));

      expect(first.granted).toContain("assistant");
      expect(second.granted).toEqual([]);
      expect(second.request).toEqual(first.request);
      expect(first.request.status).toBe("approved");
      expect(pending.map(({ id }) => id)).not.toContain(sent.body.id);
      expect(yield* featuresOf(autumn, organizationId)).toContain("assistant");
    }).pipe(Effect.scoped)
  );

  it.effect(
    "an approved Slack-only guest gets a workspace with access on their next look",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { call, userId } = yield* slackGuest("guest@slack-only.test");
        const sent = yield* call(
          ACCESS_REQUESTS_PATH,
          post({ email: "guest@slack-only.test" })
        );
        const { autumn, approvals } = fakeAutumn();
        const services = AccessRequestsLive.pipe(Layer.provideMerge(approvals));

        const looked = yield* Effect.gen(function* () {
          const approved = yield* Effect.flatMap(AccessApprovals, (service) =>
            service.approveRequest(sent.body.id, [])
          );
          const requests = yield* AccessRequests;
          const mine = yield* requests.mine({
            userId,
            email: "guest@slack-only.test",
          });
          return { approved, mine };
        }).pipe(Effect.provide(services));
        const [home] = yield* Effect.promise(() =>
          db
            .select({
              organizationId: member.organizationId,
              role: member.role,
            })
            .from(member)
            .where(eq(member.userId, userId))
        );
        const [row] = yield* requestRows(userId);

        expect(sent.body.status).toBe("pending");
        expect(looked.approved.granted).toEqual([]);
        expect(looked.mine?.status).toBe("approved");
        expect(home?.role).toBe("owner");
        expect(row?.organizationId).toBe(home?.organizationId ?? "missing");
        expect(
          yield* featuresOf(autumn, home?.organizationId ?? "missing")
        ).toContain("assistant");
        expect((yield* call("/v1/org/settings")).status).toBe(200);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a Slack-only guest asks without a workspace and pending keeps them out",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { call, userId } = yield* slackGuest("guest2@slack-only.test");
        const sent = yield* call(
          ACCESS_REQUESTS_PATH,
          post({ email: "guest2@slack-only.test" })
        );
        const settings = yield* call("/v1/org/settings");

        expect(sent.status).toBe(200);
        expect(
          (yield* requestRows(userId)).map(
            ({ organizationId }) => organizationId
          )
        ).toEqual([null]);
        expect(settings.body._tag).toBe("NoOrganization");
        expect(
          yield* Effect.promise(() =>
            db.select().from(member).where(eq(member.userId, userId))
          )
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
