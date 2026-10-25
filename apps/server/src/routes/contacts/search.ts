import { ContactSearch } from "@avazal/contacts/contact-search";
import { CurrentSession } from "@avazal/schema/principal";
import { Effect } from "effect";

interface SearchCall {
  readonly urlParams: { readonly q: string };
}

export const searchContacts = ({ urlParams }: SearchCall) =>
  Effect.gen(function* () {
    return yield* (yield* ContactSearch).search(
      yield* CurrentSession,
      urlParams.q
    );
  }).pipe(Effect.withSpan("ContactsApi.search"));
