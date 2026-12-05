import { HttpApiGroup } from "@effect/platform";
import { WorkNotFound } from "../../schema/errors";
import { WorkQuery, WorkView } from "../../schema/work-get";
import { Hinted } from "../budget";
import { operation } from "../operation";

const Work = Hinted(WorkView);

export class WorkApi extends HttpApiGroup.make("work").add(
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
) {}
