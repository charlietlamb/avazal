import { HttpApiGroup } from "@effect/platform";
import { CursorRejected, EventNotFound } from "../../schema/errors";
import { EventQuery } from "../../schema/events-get";
import { SearchQuery, SearchResult } from "../../schema/events-search";
import { LedgerEvent } from "../../schema/ledger-event";
import { Hinted } from "../budget";
import { operation } from "../operation";

const EventsSearch = Hinted(SearchResult);

export class EventsApi extends HttpApiGroup.make("events")
  .add(
    operation("events", "search", {
      summary: "Search events",
      description:
        'Events newest first where every word matches. Filter by type, type prefix, subject, actor or source. `format: "detailed"` adds a trimmed body. When the time box is hit the page ends early with `older: "truncated"`; pass the cursor to search older.',
      scope: "ledger:read",
      risk: "read",
      paginated: true,
    })
      .setPayload(SearchQuery)
      .addSuccess(EventsSearch)
      .addError(CursorRejected)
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
