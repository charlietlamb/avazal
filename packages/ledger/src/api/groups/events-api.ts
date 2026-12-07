import { HttpApiGroup } from "@effect/platform";
import { CursorRejected, EventNotFound } from "../../schema/errors";
import { EventQuery } from "../../schema/events-get";
import { SearchQuery, SearchResult } from "../../schema/events-search";
import { TailQuery, TailResult } from "../../schema/events-tail";
import { LedgerEvent } from "../../schema/ledger-event";
import { Hinted } from "../budget";
import { operation } from "../operation";

const EventsSearch = Hinted(SearchResult);
const EventsTail = Hinted(TailResult);

export class EventsApi extends HttpApiGroup.make("events")
  .add(
    operation("events", "search", {
      summary: "Search events",
      description:
        'Events newest first. With a query every word must match; without one this reads the log. Filter by type, type prefix, subject, actor, source, source kind, person or a from/to time range. `asOfSeq` is the snapshot the page was read at; pass it to events.tail to catch up. `format: "detailed"` adds a trimmed body; `format: "preview"` adds its first lines, URL and flat data for list views. When the time box is hit the page ends early with `older: "truncated"`; pass the cursor to search older.',
      scope: "ledger:read",
      risk: "read",
      paginated: true,
    })
      .setPayload(SearchQuery)
      .addSuccess(EventsSearch)
      .addError(CursorRejected)
  )
  .add(
    operation("events", "tail", {
      summary: "Read events after a sequence number",
      description:
        "Events with a sequence number above `afterSeq`, oldest first, optionally filtered by person or source kind. Poll with the returned `nextSeq` to follow the log; `nextSeq` equals `afterSeq` when nothing is new.",
      scope: "ledger:read",
      risk: "read",
    })
      .setPayload(TailQuery)
      .addSuccess(EventsTail)
  )
  .add(
    operation("events", "get", {
      summary: "Get an event",
      description:
        'One event by id, with its links and their tiers. Use `format: "detailed"` for its trimmed text, URL and data; data too large for one response is omitted with a hint.',
      scope: "ledger:read",
      risk: "read",
    })
      .setPayload(EventQuery)
      .addSuccess(Hinted(LedgerEvent))
      .addError(EventNotFound)
  ) {}
