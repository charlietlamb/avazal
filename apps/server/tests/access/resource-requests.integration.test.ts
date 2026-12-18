import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { accessRequest, resourceAccessRequest } from "@avazal/db/schema";
import {
  MY_RESOURCE_ACCESS_REQUEST_PATH,
  RESOURCE_ACCESS_REQUESTS_PATH,
} from "@avazal/schema/access/resource-requests";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { makeFetch } from "../../src/app";
import { type ApiCall, ApiHarness, apiClient } from "../api-client";
import { owned } from "../auth/membership-harness";
import { API_ORIGIN } from "../worker/worker-harness";

const create = (call: ApiCall, payload: object) =>
  call(RESOURCE_ACCESS_REQUESTS_PATH, {
    method: "POST",
    body: JSON.stringify(payload),
  });

const status = (call: ApiCall, sourceObjectId: string) =>
  call(
    `${RESOURCE_ACCESS_REQUESTS_PATH}?${new URLSearchParams({ sourceObjectId })}`
  );

it.live(ApiHarness, 60_000)("private resource access requests", (it) => {
  it.effect("requires a signed-in requester and an object id", () =>
    Effect.gen(function* () {
      const anonymous = yield* apiClient({ jar: { header: () => "" } });
      const { session } = yield* owned("requester@access.test");
      const call = yield* apiClient(session);

      expect(
        (yield* create(anonymous, { sourceObjectId: "art_private" })).status
      ).toBe(401);
      expect(
        (yield* create(call, { email: "requester@access.test" })).status
      ).toBe(400);
      expect((yield* create(call, { sourceObjectId: " " })).status).toBe(400);
      expect((yield* status(anonymous, "art_private")).status).toBe(401);
      expect((yield* call(RESOURCE_ACCESS_REQUESTS_PATH)).status).toBe(400);
      expect((yield* call(MY_RESOURCE_ACCESS_REQUEST_PATH)).body).toBeNull();
      expect((yield* anonymous(MY_RESOURCE_ACCESS_REQUEST_PATH)).status).toBe(
        401
      );
    }).pipe(Effect.scoped)
  );

  it.effect(
    "reports only the signed-in caller’s request for the named object",
    () =>
      Effect.gen(function* () {
        const requester = yield* owned("status-requester@access.test");
        const outsider = yield* owned("status-outsider@access.test");
        const call = yield* apiClient(requester.session);
        const other = yield* apiClient(outsider.session);
        const id = "art_private";
        const missing = { status: 200, body: { sent: false } };

        expect(yield* status(call, id)).toEqual(missing);
        expect((yield* create(call, { sourceObjectId: id })).status).toBe(200);
        expect(yield* status(call, id)).toEqual({
          status: 200,
          body: { sent: true },
        });
        expect(yield* status(call, "art_unrequested")).toEqual(missing);
        expect(yield* status(other, id)).toEqual(missing);
        expect(yield* other(MY_RESOURCE_ACCESS_REQUEST_PATH)).toEqual({
          status: 200,
          body: null,
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "records each opaque object id once without approving a historical request or exposing the object",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const email = "previously-pending@access.test";
        const { session, userId, organizationId } = yield* owned(email);
        const createdAt = new Date(yield* Clock.currentTimeMillis);
        yield* Effect.promise(() =>
          db.insert(accessRequest).values({
            id: "areq_historical",
            userId,
            organizationId,
            email,
            status: "pending",
            sourceObjectId: "art_private",
            createdAt,
          })
        );
        const call = yield* apiClient(session);
        expect((yield* call("/v1/chat/workspaces")).status).toBe(200);
        expect((yield* call(MY_RESOURCE_ACCESS_REQUEST_PATH)).body).toBeNull();
        expect(yield* status(call, "art_private")).toEqual({
          status: 200,
          body: { sent: false },
        });
        for (const sourceObjectId of [
          "art_private",
          "art_private",
          "doc_other",
        ]) {
          expect(
            yield* create(call, {
              sourceObjectId,
              email: "spoofed@access.test",
              referrerUserId: "forged",
            })
          ).toMatchObject({
            status: 200,
            body: {
              id: `${userId}:${sourceObjectId}`,
              email,
              status: "pending",
              sourceObjectId,
              createdAt: expect.any(String),
            },
          });
        }

        const fetch = yield* makeFetch;
        const mine = yield* Effect.promise(() =>
          fetch(
            new Request(API_ORIGIN + MY_RESOURCE_ACCESS_REQUEST_PATH, {
              headers: { cookie: session.jar.header() },
            })
          )
        );
        expect(mine.headers.get("cache-control")).toBe("private, no-store");
        expect(yield* Effect.promise(() => mine.json())).toMatchObject({
          email,
          status: "pending",
          sourceObjectId: "doc_other",
        });

        const requests = yield* Effect.promise(() =>
          db
            .select({
              sourceObjectId: resourceAccessRequest.sourceObjectId,
            })
            .from(resourceAccessRequest)
            .where(eq(resourceAccessRequest.userId, userId))
            .orderBy(resourceAccessRequest.sourceObjectId)
        );
        expect(requests).toEqual([
          { sourceObjectId: "art_private" },
          { sourceObjectId: "doc_other" },
        ]);
        const [historical] = yield* Effect.promise(() =>
          db
            .select()
            .from(accessRequest)
            .where(eq(accessRequest.id, "areq_historical"))
        );
        expect(historical).toMatchObject({
          sourceObjectId: "art_private",
          status: "pending",
          reviewedAt: null,
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "bounds new requests without blocking retries or other accounts",
    () =>
      Effect.gen(function* () {
        const requester = yield* owned("budget-requester@access.test");
        const outsider = yield* owned("budget-outsider@access.test");
        const call = yield* apiClient(requester.session);
        const other = yield* apiClient(outsider.session);
        for (let index = 0; index < 10; index += 1) {
          expect(
            (yield* create(call, { sourceObjectId: `art_${index}` })).status
          ).toBe(200);
        }
        expect(
          (yield* create(call, { sourceObjectId: "art_overflow" })).status
        ).toBe(429);
        expect((yield* create(call, { sourceObjectId: "art_0" })).status).toBe(
          200
        );
        expect(
          (yield* create(other, { sourceObjectId: "art_overflow" })).status
        ).toBe(200);
      }).pipe(Effect.scoped)
  );
});
