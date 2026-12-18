import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import { withholdWorkspaceFeatures } from "../test-billing";
import { owned, post } from "./membership-harness";

it.live(ApiHarness, 60_000)("workspace access", (it) => {
  it.effect("the workspace probe still requires a session", () =>
    Effect.gen(function* () {
      const call = yield* apiClient({ jar: { header: () => "" } });
      expect(yield* call("/v1/access")).toEqual({
        status: 401,
        body: undefined,
      });
    }).pipe(Effect.scoped)
  );

  it.effect(
    "an owner without a plan can open Chat and invite without gaining Gmail",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { session, organizationId, userId } =
          yield* owned("owner@no-plan.test");
        yield* Effect.promise(() =>
          db
            .update(user)
            .set({ emailVerified: true })
            .where(eq(user.id, userId))
        );
        yield* withholdWorkspaceFeatures(organizationId);

        const call = yield* apiClient(session);
        expect((yield* call("/v1/access")).status).toBe(204);
        expect(yield* call("/v1/chat/workspaces")).toEqual({
          status: 200,
          body: [],
        });
        expect((yield* call("/v1/org/settings")).status).toBe(200);
        expect(
          yield* post(session, "/api/auth/organization/invite-member", {
            email: "teammate@elsewhere.test",
            role: "member",
            organizationId,
          }).pipe(Effect.map(({ status }) => status))
        ).toBe(200);
        const mail = yield* call("/v1/mail/settings/ai");
        expect(mail.status).toBe(403);
        expect(mail.body).toMatchObject({
          _tag: "FeatureOff",
          feature: "gmail",
        });
      }).pipe(Effect.scoped)
  );
});
