import { HttpApiGroup } from "@effect/platform";
import { CursorRejected } from "../../schema/errors";
import { TimelineQuery, TimelineResult } from "../../schema/timeline-get";
import { Hinted } from "../budget";
import { operation } from "../operation";

const Timeline = Hinted(TimelineResult);

export class TimelineApi extends HttpApiGroup.make("timeline").add(
  operation("timeline", "get", {
    summary: "Get a timeline",
    description:
      "What a person (from people.find) or an actor key worked on: work items and ungrouped subjects, latest event each, most recent first.",
    scope: "ledger:read",
    risk: "read",
    paginated: true,
  })
    .setPayload(TimelineQuery)
    .addSuccess(Timeline)
    .addError(CursorRejected)
) {}
