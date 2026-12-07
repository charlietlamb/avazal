import { HttpApiGroup } from "@effect/platform";
import { CursorRejected, WorkNotFound } from "../../schema/errors";
import { WorkQuery, WorkView } from "../../schema/work-get";
import { WorkListQuery, WorkListResult } from "../../schema/work-list";
import { Hinted } from "../budget";
import { operation } from "../operation";

const Work = Hinted(WorkView);

export class WorkApi extends HttpApiGroup.make("work")
  .add(
    operation("work", "get", {
      summary: "Get a work item",
      description:
        'One work item from an event id, subject or work id: its members (overlay members marked `auto` with their score), events in time order, links with their tier, suggestions and pending judgements. Use it to answer whether something shipped. `format: "detailed"` adds each event\'s trimmed text, URL and data. It holds the first event and the latest ones; pass `skip` to read events in time order after skipping that many of the earliest.',
      scope: "ledger:read",
      risk: "read",
    })
      .setPayload(WorkQuery)
      .addSuccess(Work)
      .addError(WorkNotFound)
  )
  .add(
    operation("work", "list", {
      summary: "List work items",
      description:
        "Work items most recently active first, each with its key, title and board state (todo, in_progress, in_review, deploy_failed, shipped, closed, canceled), the kinds of source it touches and the people on it. Filter by board state, person (from people.find), text in the key or title (case-insensitive, up to 200 characters) and last activity window. With a board or text filter a page can hold fewer items than limit, even none, while nextCursor is still set: keep paging until nextCursor is null. Paging follows last activity as it is now, so an item that becomes active between pages can jump above the cursor and be missing from the later pages; start again without the cursor to see it.",
      scope: "ledger:read",
      risk: "read",
      paginated: true,
    })
      .setPayload(WorkListQuery)
      .addSuccess(Hinted(WorkListResult))
      .addError(CursorRejected)
  ) {}
