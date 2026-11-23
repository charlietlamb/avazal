import type { Member } from "@avazal/schema/principal";
import { Effect } from "effect";
import type { BindingRow } from "../sync/sync-repository";
import { DocumentSourceAccess } from "./source-access";

/* One rule for every reader of a connected document, Documents and object
   refs alike: the live provider check behind DocumentSourceAccess, skipped
   while sync has the source marked unavailable. */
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
  const visible = (member: Member, bindings: readonly BindingRow[]) =>
    Effect.filter(bindings, (binding) => live(member, binding, true), {
      concurrency: 8,
    });
  return { check: access.check, live, visible };
});
