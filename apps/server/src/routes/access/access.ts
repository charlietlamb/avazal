import { Grants } from "@avazal/access/grants";
import {
  RateBudgets,
  RateBudgetsLive,
} from "@avazal/chat/repositories/rate-budgets";
import { atLeast, requiredLevel } from "@avazal/schema/access/level";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { RateLimited } from "@avazal/schema/errors";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Duration, Effect, Layer } from "effect";
import { accessCases } from "../../http/access-cases";
import { badRequest, conflict, notFound } from "../../http/api-errors";
import { makeGrantViews } from "./grant-views";
import { makeSharedChanged } from "./shared-changed";

const CHANGES_PER_MINUTE = 30;
const CHANGE_INTERVAL = Duration.millis(
  Math.ceil(Duration.toMillis(Duration.minutes(1)) / CHANGES_PER_MINUTE)
);

const grantFailures = {
  ...accessCases,
  InvalidGrantee: badRequest,
  GrantLimit: conflict,
} as const;

export const AccessApiLive = HttpApiBuilder.group(
  AvazalApi,
  "access",
  (handlers) =>
    Effect.gen(function* () {
      const grants = yield* Grants;
      const budgets = yield* RateBudgets;
      const render = yield* makeGrantViews;
      const publish = yield* makeSharedChanged;

      const limited = (member: Member, action: "share" | "revoke") =>
        budgets
          .reserve(
            {
              provider: "avazal",
              workspaceExternalId: member.organizationId,
              bucket: `access-${action}:${member.userId}`,
            },
            CHANGE_INTERVAL,
            Duration.zero,
            CHANGES_PER_MINUTE
          )
          .pipe(
            Effect.asVoid,
            Effect.catchTag("RateLimited", ({ retryAfter }) =>
              Effect.fail(
                new RateLimited({
                  message: "Too many sharing changes right now",
                  retryAfterSeconds: Math.max(
                    1,
                    Math.ceil(Duration.toSeconds(retryAfter))
                  ),
                })
              )
            )
          );

      return handlers
        .handle("share", ({ payload }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            yield* limited(member, "share");
            const grant = yield* grants
              .share(member, payload.ref, payload.to, payload.level)
              .pipe(Effect.catchTags(grantFailures));
            yield* publish(grant, member);
            const [view] = yield* render(member, [grant]);
            return view ?? (yield* Effect.dieMessage("grant view missing"));
          }).pipe(Effect.withSpan("AccessApi.share"))
        )
        .handle("grants", ({ urlParams }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const { level, grants: live } = yield* grants
              .list(member, urlParams)
              .pipe(
                Effect.catchTags({
                  NotVisible: notFound,
                  NotPermitted: notFound,
                })
              );
            return {
              access: {
                level,
                canShare: atLeast(
                  level,
                  requiredLevel(urlParams._tag, "share")
                ),
              },
              grants: yield* render(member, live),
            };
          }).pipe(Effect.withSpan("AccessApi.grants"))
        )
        .handle("revoke", ({ path }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            yield* limited(member, "revoke");
            const grant = yield* grants.revoke(member, path.id).pipe(
              Effect.catchTags({
                NotPermitted: accessCases.NotPermitted,
                GrantNotFound: notFound,
              })
            );
            yield* publish(grant, member);
          }).pipe(Effect.withSpan("AccessApi.revoke"))
        );
    })
).pipe(Layer.provide(RateBudgetsLive));
