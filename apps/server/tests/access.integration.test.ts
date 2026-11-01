import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { member, user } from "@avazal/db/schema";
import { browserSession, signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "./api-client";
import { approve, waitlist } from "./test-billing";

const API_ORIGIN = "http://127.0.0.1:3003";
const WEB_URL = "http://localhost:3005";

const signedUpOwner = (email: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const db = yield* Database;
    const browser = browserSession(
      (request) => auth.handler(request),
      API_ORIGIN,
      WEB_URL
    );
    yield* signUp(browser, email);
    yield* Effect.promise(() =>
      db.update(user).set({ emailVerified: true }).where(eq(user.email, email))
    );
    const call = yield* apiClient(browser);
    yield* call("/v1/org/settings");
    const [home] = yield* Effect.promise(() =>
      db
        .select({ organizationId: member.organizationId })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(eq(user.email, email))
    );
    return { call, organizationId: home?.organizationId ?? "missing" };
  });

const invite = (
  call: Effect.Effect.Success<ReturnType<typeof apiClient>>,
  organizationId: string
) =>
  call("/api/auth/organization/invite-member", {
    method: "POST",
    body: JSON.stringify({
      email: "teammate@elsewhere.test",
      role: "member",
      organizationId,
    }),
  });

it.live(ApiHarness, 60_000)("workspace access", (it) => {
  it.effect(
    "a waitlisted workspace is kept out of the API and can't invite",
    () =>
      Effect.gen(function* () {
        const { call, organizationId } = yield* signedUpOwner(
          "owner@waitlisted.test"
        );
        yield* waitlist(organizationId);

        const settings = yield* call("/v1/org/settings");
        const access = yield* call("/v1/access");
        const invited = yield* invite(call, organizationId);

        expect(settings.status).toBe(403);
        expect(settings.body._tag).toBe("AccessPending");
        expect(access.status).toBe(403);
        expect(access.body._tag).toBe("AccessPending");
        expect(invited.status).toBe(403);
        expect(invited.body.code).toBe("ACCESS_PENDING");
      }).pipe(Effect.scoped)
  );

  it.effect("approving a workspace lets it in and opens invites", () =>
    Effect.gen(function* () {
      const { call, organizationId } = yield* signedUpOwner(
        "owner@approved.test"
      );
      yield* waitlist(organizationId);
      yield* approve(organizationId);

      expect((yield* call("/v1/access")).status).toBe(204);
      expect((yield* call("/v1/org/settings")).status).toBe(200);
      expect((yield* invite(call, organizationId)).status).toBe(200);
    }).pipe(Effect.scoped)
  );
});
