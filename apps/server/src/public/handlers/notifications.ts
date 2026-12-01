import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { notificationsCreate } from "../../ambient/ambient-tools";
import { applyAmbient } from "../../ambient/apply-tool";

export const PublicNotificationsLive = HttpApiBuilder.group(
  PublicApi,
  "notifications",
  (handlers) =>
    handlers.handle("create", ({ payload }) =>
      applyAmbient(notificationsCreate, payload)
    )
);
