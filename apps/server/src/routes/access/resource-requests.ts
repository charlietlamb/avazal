import {
  RateBudgets,
  RateBudgetsLive,
} from "@avazal/chat/repositories/rate-budgets";
import { Database } from "@avazal/db/client";
import { resourceAccessRequest } from "@avazal/db/schema";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { RateLimited } from "@avazal/schema/errors";
import { HttpApiBuilder, HttpApp, HttpServerResponse } from "@effect/platform";
import { and, desc, eq } from "drizzle-orm";
import { Clock, DateTime, Duration, Effect, Layer } from "effect";
import { makeSignedIn } from "../authentication";

const requestBudget = (budgets: typeof RateBudgets.Service, userId: string) =>
  budgets
    .reserve(
      {
        provider: "avazal",
        workspaceExternalId: userId,
        bucket: "resource-access-request",
      },
      Duration.seconds(6),
      Duration.zero,
      10
    )
    .pipe(
      Effect.catchTag(
        "RateLimited",
        ({ retryAfter }) =>
          new RateLimited({
            message: "Too many private resource requests",
            retryAfterSeconds: Math.max(
              1,
              Math.ceil(Duration.toSeconds(retryAfter))
            ),
          })
      )
    );

const noStore = HttpApp.appendPreResponseHandler((_, response) =>
  Effect.succeed(
    HttpServerResponse.setHeader(response, "cache-control", "private, no-store")
  )
);

const receipt = (
  {
    userId,
    sourceObjectId,
    createdAt,
  }: typeof resourceAccessRequest.$inferSelect,
  email: string
) => ({
  id: [userId, sourceObjectId].join(":"),
  email,
  status: "pending" as const,
  sourceObjectId,
  createdAt: DateTime.unsafeMake(createdAt),
});

export const ResourceAccessRequestsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "resourceAccessRequests",
  (handlers) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const signedIn = yield* makeSignedIn;
      const budgets = yield* RateBudgets;
      const requestFor = (userId: string, sourceObjectId: string) =>
        db.query.resourceAccessRequest.findFirst({
          where: and(
            eq(resourceAccessRequest.userId, userId),
            eq(resourceAccessRequest.sourceObjectId, sourceObjectId)
          ),
        });
      return handlers
        .handle("create", ({ payload: { sourceObjectId } }) =>
          Effect.gen(function* () {
            yield* noStore;
            const { session, userId } = yield* signedIn;
            const existing = yield* Effect.promise(() =>
              requestFor(userId, sourceObjectId)
            );
            if (existing !== undefined) {
              return receipt(existing, session.user.email);
            }
            yield* requestBudget(budgets, userId);
            const createdAt = new Date(yield* Clock.currentTimeMillis);
            yield* Effect.promise(() =>
              db
                .insert(resourceAccessRequest)
                .values({
                  userId,
                  sourceObjectId,
                  createdAt,
                })
                .onConflictDoNothing()
            );
            const saved = yield* Effect.promise(() =>
              requestFor(userId, sourceObjectId)
            );
            if (saved === undefined) {
              return yield* Effect.dieMessage(
                "resource access request not stored"
              );
            }
            return receipt(saved, session.user.email);
          }).pipe(Effect.withSpan("ResourceAccessRequestsApi.create"))
        )
        .handle("status", ({ urlParams: { sourceObjectId } }) =>
          Effect.gen(function* () {
            yield* noStore;
            const { userId } = yield* signedIn;
            const saved = yield* Effect.promise(() =>
              requestFor(userId, sourceObjectId)
            );
            return { sent: saved !== undefined };
          }).pipe(Effect.withSpan("ResourceAccessRequestsApi.status"))
        )
        .handle("mine", () =>
          Effect.gen(function* () {
            yield* noStore;
            const { session, userId } = yield* signedIn;
            const saved = yield* Effect.promise(() =>
              db.query.resourceAccessRequest.findFirst({
                where: eq(resourceAccessRequest.userId, userId),
                orderBy: [
                  desc(resourceAccessRequest.createdAt),
                  desc(resourceAccessRequest.sourceObjectId),
                ],
              })
            );
            return saved === undefined
              ? null
              : receipt(saved, session.user.email);
          }).pipe(Effect.withSpan("ResourceAccessRequestsApi.mine"))
        );
    })
).pipe(Layer.provide(RateBudgetsLive));
