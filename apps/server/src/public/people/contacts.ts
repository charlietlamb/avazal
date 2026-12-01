import { ContactId } from "@avazal/schema/contacts/contacts";
import type { PublicPerson } from "@avazal/schema/public/people";
import { Effect, Schema } from "effect";
import { delegate } from "../delegate";
import { paginate, paginateFrom, timeOf } from "../page";
import { expectPrefix } from "../target";
import { contactPerson } from "./person";
import type { PeopleSource } from "./source";

const CONTACT = "a contact id cnt_…";
const contactId = (id: string) =>
  Schema.decodeSync(ContactId)(id as `cnt_${string}`);

export const contactPeople: PeopleSource & {
  readonly update: (
    id: string,
    patch: {
      readonly pinned?: boolean | undefined;
      readonly hidden?: boolean | undefined;
      readonly name?: string | null | undefined;
    }
  ) => ReturnType<PeopleSource["get"]>;
} = {
  list: (payload) =>
    payload.query === undefined
      ? paginate(
          "people.list",
          payload,
          {
            key: (person: PublicPerson) => [
              person.provider._tag === "contacts"
                ? timeOf(person.provider.lastInteractionAt)
                : 0,
              person.id,
            ],
            order: ["desc", "asc"],
          },
          (api) =>
            Effect.map(api.contacts.list(), (contacts) =>
              contacts.map(contactPerson)
            )
        )
      : paginateFrom(
          "people.list",
          payload,
          (api) =>
            Effect.zipWith(
              api.contacts.search({ urlParams: { q: payload.query ?? "" } }),
              api.contacts.list(),
              (found, all) => {
                const byId = new Map(
                  all.map((contact) => [contact.id, contact])
                );
                return found.flatMap(({ id }) => {
                  const contact = byId.get(id);
                  return contact === undefined ? [] : [contactPerson(contact)];
                });
              }
            ),
          (people) => [people, {}]
        ),
  get: (id) =>
    Effect.flatMap(expectPrefix(id, ["cnt"], CONTACT), () =>
      delegate((api) =>
        Effect.map(
          api.contacts.detail({ path: { contactId: contactId(id) } }),
          contactPerson
        )
      )
    ),
  update: (id, { name, ...patch }) =>
    Effect.flatMap(expectPrefix(id, ["cnt"], CONTACT), () =>
      delegate((api) =>
        Effect.flatMap(
          api.contacts.update({
            path: { contactId: contactId(id) },
            payload: {
              ...patch,
              ...(name === undefined ? {} : { nameOverride: name }),
            },
          }),
          () =>
            Effect.map(
              api.contacts.detail({ path: { contactId: contactId(id) } }),
              contactPerson
            )
        )
      )
    ),
};
