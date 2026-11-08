import { ContactSuggestion } from "@avazal/schema/contacts/contacts";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Schema } from "effect";
import {
  ContactDirectory,
  ContactDirectoryLive,
} from "../repositories/contacts/contact-directory";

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
    const directory = yield* ContactDirectory;
    return ContactSearch.of({
      search: (owner, raw) => {
        const query = raw.trim().toLowerCase();
        return (
          query === ""
            ? Effect.succeed([])
            : directory.search(owner, query).pipe(
                Effect.map((matches) =>
                  decodeSuggestions(
                    matches.map((match) => ({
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
).pipe(Layer.provide(ContactDirectoryLive));
