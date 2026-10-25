import { ContactBook } from "@avazal/contacts/contact-book";
import { CurrentSession } from "@avazal/schema/principal";
import { Effect } from "effect";

export const listContacts = () =>
  Effect.gen(function* () {
    return yield* (yield* ContactBook).list(yield* CurrentSession);
  }).pipe(Effect.withSpan("ContactsApi.list"));
