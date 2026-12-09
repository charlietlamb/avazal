import { workResolveCueOf } from "../../asks/cues/resolve-cues";
import type { LedgerEvent } from "../../schema/ledger-event";
import type { Lifecycle, ThreadEvent } from "../facts-of";
import { type Finish, finishOf } from "../finish";

export const workLifecycle = (
  target: string | undefined,
  events: readonly ThreadEvent[]
): Lifecycle | undefined => {
  if (target === undefined) {
    return;
  }
  const terminal: Finish[] = [];
  const reopened: LedgerEvent[] = [];
  for (const { event, data } of events) {
    if (event.subject !== target) {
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
