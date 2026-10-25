import { ContactBook } from "@avazal/contacts/contact-book";
import type { ContactId } from "@avazal/schema/contacts";
import { CurrentSession } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

interface DetailCall {
  readonly path: { readonly contactId: ContactId };
}

export const contactDetail = ({ path }: DetailCall) =>
  Effect.gen(function* () {
    const found = yield* (yield* ContactBook).detail(
      yield* CurrentSession,
      path.contactId
    );
    return yield* Effect.mapError(found, () => new HttpApiError.NotFound());
  }).pipe(Effect.withSpan("ContactsApi.detail"));
