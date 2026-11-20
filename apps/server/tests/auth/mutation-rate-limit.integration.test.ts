import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { requestRateLimit, user } from "@avazal/db/schema";
import { signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { MUTATIONS_PER_WINDOW } from "../../src/http/mutation-rate-limit";
import { ApiHarness, apiClient } from "../api-client";
import { authSession } from "../worker/worker-harness";

const owner = (email: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const browser = yield* authSession;
    yield* signUp(browser, email);
    const call = yield* apiClient(browser);
    expect((yield* call("/v1/org/settings")).status).toBe(200);
    const [row] = yield* Effect.promise(() =>
      db.select({ id: user.id }).from(user).where(eq(user.email, email))
    );
    if (row === undefined) {
      return yield* Effect.die("missing test user");
    }
    return { call, userId: row.id };
  });

const heartbeat = (call: Effect.Effect.Success<ReturnType<typeof apiClient>>) =>
  call("/v1/realtime/heartbeat", {
    method: "POST",
    body: JSON.stringify({ workspaceIds: [], watching: [] }),
  });

it.live(ApiHarness, 90_000)("dashboard mutation rate limit", (it) => {
  it.effect(
    "limits the 601st mutation, leaves reads and other users alone, and resets",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { call, userId } = yield* owner("limited@rate.test");
        for (let index = 0; index < MUTATIONS_PER_WINDOW; index += 1) {
          expect((yield* heartbeat(call)).status).toBe(200);
        }
        const limited = yield* heartbeat(call);
        expect(limited.status).toBe(429);
        expect(limited.body._tag).toBe("RateLimited");
        expect(limited.body.retryAfterSeconds).toBeGreaterThanOrEqual(1);
        expect(limited.body.retryAfterSeconds).toBeLessThanOrEqual(60);
        for (const [path, body] of [
          ["/v1/mail/settings/ai", { draftsEnabled: true, instructions: "" }],
          ["/v1/calendar/calendars/selection", { calendarIds: [] }],
        ] as const) {
          const featureLimited = yield* call(path, {
            method: "PUT",
            body: JSON.stringify(body),
          });
          expect(featureLimited.status).toBe(429);
          expect(featureLimited.body._tag).toBe("RateLimited");
          expect(featureLimited.body.retryAfterSeconds).toBeGreaterThanOrEqual(
            1
          );
        }
        expect((yield* call("/v1/org/settings")).status).toBe(200);
        const other = yield* owner("other@rate.test");
        expect((yield* heartbeat(other.call)).status).toBe(200);

        const now = yield* Clock.currentTimeMillis;
        yield* Effect.promise(() =>
          db
            .update(requestRateLimit)
            .set({ windowStartedAt: new Date(now - 60_000) })
            .where(eq(requestRateLimit.userId, userId))
        );
        expect((yield* heartbeat(call)).status).toBe(200);
        const [row] = yield* Effect.promise(() =>
          db
            .select()
            .from(requestRateLimit)
            .where(eq(requestRateLimit.userId, userId))
        );
        expect(row?.count).toBe(1);
        expect(row?.windowStartedAt.getTime()).toBeGreaterThanOrEqual(now);
      }).pipe(Effect.scoped)
  );

  it.effect("delegated agent mutations do not consume the session budget", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { call, userId } = yield* owner("agent@rate.test");
      const created = yield* call("/v1/agents/keys", {
        method: "POST",
        body: JSON.stringify({ name: "Rate test", scopes: ["mail:write"] }),
      });
      expect(created.status).toBe(201);
      yield* Effect.promise(() =>
        db
          .update(requestRateLimit)
          .set({ count: MUTATIONS_PER_WINDOW })
          .where(eq(requestRateLimit.userId, userId))
      );
      const delegated = yield* call("/v1/drafts.create", {
        method: "POST",
        headers: { "x-api-key": created.body.secret },
        body: JSON.stringify({
          to: ["friend@example.test"],
          cc: [],
          bcc: [],
          subject: "Hello",
          body: "Hello",
        }),
      });
      expect(delegated.status).toBe(409);
      expect(delegated.body._tag).toBe("NoMailbox");
      const [row] = yield* Effect.promise(() =>
        db
          .select()
          .from(requestRateLimit)
          .where(eq(requestRateLimit.userId, userId))
      );
      expect(row?.count).toBe(MUTATIONS_PER_WINDOW);
    }).pipe(Effect.scoped)
  );

  it.effect("fails open when the limiter table is unavailable", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { call } = yield* owner("unavailable@rate.test");
      yield* Effect.acquireRelease(
        Effect.promise(() =>
          db.execute(
            sql`alter table request_rate_limits rename to unavailable_rate_limits`
          )
        ),
        () =>
          Effect.promise(() =>
            db.execute(
              sql`alter table unavailable_rate_limits rename to request_rate_limits`
            )
          )
      );
      expect((yield* heartbeat(call)).status).toBe(200);
    }).pipe(Effect.scoped)
  );
});
