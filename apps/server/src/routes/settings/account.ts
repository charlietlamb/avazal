import { AccountDeletion } from "@avazal/auth/deletion/account-deletion";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const AccountApiLive = HttpApiBuilder.group(
  AvazalApi,
  "account",
  (handlers) =>
    Effect.gen(function* () {
      const accounts = yield* AccountDeletion;
      return handlers
        .handle("deletionStatus", () =>
          Effect.flatMap(CurrentMember, (actor) =>
            accounts.status(actor.userId)
          )
        )
        .handle("requestDeletion", ({ payload }) =>
          Effect.flatMap(CurrentMember, (actor) =>
            accounts.request(actor, payload.confirmation)
          )
        )
        .handle("cancelDeletion", () =>
          Effect.flatMap(CurrentMember, (actor) =>
            accounts.cancel(actor.userId)
          )
        );
    })
);
