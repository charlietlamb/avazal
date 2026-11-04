import { ContactBook } from "@avazal/contacts/contact-book";
import { ContactSearch } from "@avazal/contacts/contact-search";
import { AvazalApi } from "@avazal/schema/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const ContactsLive = HttpApiBuilder.group(
  AvazalApi,
  "contacts",
  (handlers) =>
    Effect.gen(function* () {
      const book = yield* ContactBook;
      const search = yield* ContactSearch;

      return handlers
        .handle("search", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            search.search(member, urlParams.q)
          ).pipe(Effect.withSpan("ContactsApi.search"))
        )
        .handle("list", () =>
          Effect.flatMap(CurrentMember, book.list).pipe(
            Effect.withSpan("ContactsApi.list")
          )
        )
        .handle("detail", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            book.detail(member, path.contactId)
          ).pipe(
            Effect.flatMap(Effect.mapError(() => new HttpApiError.NotFound())),
            Effect.withSpan("ContactsApi.detail")
          )
        )
        .handle("update", ({ path, payload }) =>
          Effect.gen(function* () {
            const updated = yield* book.update(
              yield* CurrentMember,
              path.contactId,
              payload
            );
            if (!updated) {
              return yield* new HttpApiError.NotFound();
            }
          }).pipe(Effect.withSpan("ContactsApi.update"))
        );
    })
);
