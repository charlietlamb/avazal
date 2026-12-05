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
        "One work item from an event id, subject or work id: its members (overlay members marked `auto` with their score), events in time order, links with their tier, suggestions and pending judgements. Use it to answer whether something shipped.",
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
        "Work items most recently active first, each with its key, title and board state (todo, in_progress, in_review, deploy_failed, shipped), the kinds of source it touches and the people on it. Filter by board state, person (from people.find) and last activity window.",
      scope: "ledger:read",
      risk: "read",
      paginated: true,
    })
      .setPayload(WorkListQuery)
      .addSuccess(Hinted(WorkListResult))
      .addError(CursorRejected)
  ) {}
