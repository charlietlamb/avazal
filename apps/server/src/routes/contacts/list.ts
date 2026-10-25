import { ContactBook } from "@avazal/contacts/contact-book";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";

export const listContacts = () =>
  Effect.gen(function* () {
    return yield* (yield* ContactBook).list(yield* CurrentMember);
  }).pipe(Effect.withSpan("ContactsApi.list"));
