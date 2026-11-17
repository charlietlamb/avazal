import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer } from "effect";
import { AuditLog, AuditLogLive } from "../../audit/audit-log";
import { requirePermission } from "../../http/permit";

export const AuditApiLive = HttpApiBuilder.group(
  AvazalApi,
  "audit",
  (handlers) =>
    Effect.gen(function* () {
      const audit = yield* AuditLog;
      return handlers.handle("list", ({ urlParams }) =>
        Effect.gen(function* () {
          const member = yield* requirePermission({ audit: ["read"] });
          return yield* audit.list(member.organizationId, urlParams);
        }).pipe(Effect.withSpan("AuditApi.list"))
      );
    })
).pipe(Layer.provide(AuditLogLive));
