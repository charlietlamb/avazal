import type { Member } from "@avazal/schema/principal";
import { Effect } from "effect";
import type { BindingRow } from "../sync/sync-repository";
import { DocumentSourceAccess } from "./source-access";

export const sourceVisibility = Effect.gen(function* () {
  const access = yield* DocumentSourceAccess;
  const live = (member: Member, binding: BindingRow, revalidate = false) =>
    binding.unavailableAt === null
      ? access.check(member, binding, revalidate).pipe(
          Effect.tapError((error) =>
            Effect.logDebug("Connected document hidden from list").pipe(
              Effect.annotateLogs({
                documentId: binding.documentId,
                reason: error._tag,
              })
            )
          ),
          Effect.match({ onFailure: () => false, onSuccess: () => true })
        )
      : Effect.succeed(false);
  return { check: access.check, live };
});
