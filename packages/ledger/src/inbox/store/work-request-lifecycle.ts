import { linearIssueId, workResolveCueOf } from "../../asks/cues/resolve-cues";
import type { LedgerEvent } from "../../schema/ledger-event";
import type { Lifecycle, ThreadEvent } from "../facts-of";
import { type Finish, finishOf } from "../finish";
import type { RequestedWork } from "./work-requests-repository";

export const workLifecycle = (
  target: RequestedWork | undefined,
  events: readonly ThreadEvent[]
): Lifecycle | undefined => {
  if (target === undefined) {
    return;
  }
  const terminal: Finish[] = [];
  const reopened: LedgerEvent[] = [];
  for (const { event, data } of events) {
    if (
      event.subject !== target.subject ||
      event.sourceId !== target.source ||
      (target.subject.startsWith("linear:") &&
        linearIssueId(data) !== target.linearId)
    ) {
      continue;
    }
    const cue = workResolveCueOf(event.type, data);
    if (cue === "open") {
      reopened.push(event);
    } else if (cue !== undefined) {
      const finish = finishOf(cue, event, false);
      if (finish !== undefined) {
        terminal.push(finish);
      }
    }
  }
  return {
    finishes: terminal,
    reopens: reopened,
  };
};
