import { Database } from "@avazal/db/client";
import { resourceAccessRequest } from "@avazal/db/schema";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder, HttpApp, HttpServerResponse } from "@effect/platform";
import { and, desc, eq } from "drizzle-orm";
import { Clock, DateTime, Effect } from "effect";
import { makeSignedIn } from "../authentication";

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
);
