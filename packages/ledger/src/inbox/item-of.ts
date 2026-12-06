import { Option } from "effect";
import type { Cause, InboxItem } from "../schema/inbox";
import { exitOf } from "./exit";
import type { AskFacts, InboxMark } from "./facts";
import { stageOf } from "./stage";

const seqOf = (cause: Cause | undefined) =>
  cause === undefined || cause._tag === "unlinked" ? 0 : cause.event.seq;

export const itemOf = (
  facts: AskFacts,
  mark: InboxMark | undefined,
  now: number
): Option.Option<InboxItem> => {
  const { stage, shownAs, cause } = stageOf(facts, mark, now);
  if (stage === "hidden") {
    return Option.none();
  }
  const { ask, chain } = facts;
  return Option.some({
    ask: ask.id,
    kind: ask.kind,
    reason: ask.reason,
    stage,
    shownAs,
    title: ask.title,
    asker: ask.asker,
    cause,
    place: ask.place,
    chain,
    exit: exitOf(stage, shownAs, chain),
    openUrl: ask.openUrl,
    lastAskedAt: ask.event.occurredAt,
    unread: (mark?.seenSeq ?? -1) < Math.max(ask.seq, seqOf(cause)),
  });
};
