import { Database } from "@avazal/db/client";
import { ContactSuggestion } from "@avazal/schema/contacts";
import type { Session } from "@avazal/schema/mail";
import { Context, Effect, Layer, Schema } from "effect";
import { rankContacts } from "../domain/search-rank";
import { searchCandidates } from "../repositories/contacts";

export interface ContactSearchShape {
  readonly search: (
    owner: Session,
    query: string
  ) => Effect.Effect<readonly ContactSuggestion[]>;
}

export class ContactSearch extends Context.Tag(
  "@avazal/contacts/ContactSearch"
)<ContactSearch, ContactSearchShape>() {}

const decodeSuggestions = Schema.decodeUnknownSync(
  Schema.Array(ContactSuggestion)
);

export const ContactSearchLive = Layer.effect(
  ContactSearch,
  Effect.gen(function* () {
    const db = yield* Database;
    return ContactSearch.of({
      search: (owner, raw) => {
        const query = raw.trim().toLowerCase();
        return (
          query === ""
            ? Effect.succeed([])
            : Effect.promise(() => searchCandidates(db, owner, query)).pipe(
                Effect.map((candidates) =>
                  decodeSuggestions(
                    rankContacts(query, candidates).map((match) => ({
                      id: match.id,
                      name: match.name ?? match.address,
                      email: match.address,
                    }))
                  )
                )
              )
        ).pipe(
          Effect.withSpan("ContactSearch.search"),
          Effect.annotateLogs({ userId: owner.userId })
        );
      },
    });
  })
);
