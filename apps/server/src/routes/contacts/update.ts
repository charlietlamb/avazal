import { ContactBook } from "@avazal/contacts/contact-book";
import type { ContactId, ContactPatch } from "@avazal/schema/contacts";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

interface UpdateCall {
  readonly path: { readonly contactId: ContactId };
  readonly payload: ContactPatch;
}

export const updateContact = ({ path, payload }: UpdateCall) =>
  Effect.gen(function* () {
    const updated = yield* (yield* ContactBook).update(
      yield* CurrentMember,
      path.contactId,
      payload
    );
    if (!updated) {
      return yield* new HttpApiError.NotFound();
    }
  }).pipe(Effect.withSpan("ContactsApi.update"));
