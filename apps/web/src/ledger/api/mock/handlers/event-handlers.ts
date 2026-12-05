import type { Handlers } from "@/ledger/api/mock/handler";
import { pageOf } from "@/ledger/api/mock/page";

export const eventHandlers = {
  "events.search": (store, { people, cursor, limit }) =>
    pageOf(
      store.events.filter(
        (event) =>
          !people?.length ||
          (event.person !== undefined && people.includes(event.person.id))
      ),
      cursor,
      limit
    ),
} satisfies Partial<Handlers>;
