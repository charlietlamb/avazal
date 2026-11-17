import { mayStartLocalRun } from "@avazal/schema/agents/local-run-access";
import type { Session } from "@avazal/schema/principal";
import { Effect } from "effect";
import { LocalRunSettingsRepository } from "../repositories/local-run-settings";

export const makeDeviceAccess = Effect.gen(function* () {
  const settings = yield* LocalRunSettingsRepository;
  return (
    device: { readonly organizationId: string; readonly ownerUserId: string },
    requesterId: string
  ) =>
    settings
      .get({
        organizationId: device.organizationId,
        userId: device.ownerUserId,
      } satisfies Session)
      .pipe(
        Effect.map((policy) =>
          mayStartLocalRun({
            ...policy,
            ownerId: device.ownerUserId,
            requesterId,
          })
        )
      );
});
