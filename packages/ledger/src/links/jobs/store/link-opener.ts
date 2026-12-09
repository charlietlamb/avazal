import { Effect, Option, Schema, Struct } from "effect";
import type { LedgerEvent } from "../../../schema/ledger-event";
import type { EventRow } from "../../../store/event-columns";
import { openEvents } from "../../../store/event-reader";
import { makeStoreMethods } from "../../../store/store-methods";
import type { LinkEvent } from "../../extract/link-event";
import { Name } from "../../model/rows";

const isName = Schema.is(Name);

const linkEventOf = (event: LedgerEvent): Option.Option<LinkEvent> => {
  const producer = event.subject.split(":", 1)[0] ?? "";
  return isName(producer)
    ? Option.some({
        ...Struct.pick(
          event,
          "id",
          "subject",
          "type",
          "occurredAt",
          "actor",
          "title",
          "text",
          "url",
          "data",
          "refs"
        ),
        producer,
      })
    : Option.none();
};

export const makeLinkOpener = (store: string) =>
  Effect.map(makeStoreMethods(store), ({ forOrg }) => ({
    forOrg,
    open: (orgId: string) => (rows: readonly EventRow[]) =>
      forOrg(
        "open",
        orgId
      )(openEvents(rows, "detailed")).pipe(
        Effect.map((opened) =>
          opened.flatMap(({ event }) => Option.toArray(linkEventOf(event)))
        )
      ),
  }));
