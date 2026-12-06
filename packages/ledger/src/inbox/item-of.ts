import { Option } from "effect";
import type { InboxItem } from "../schema/inbox";
import { exitOf } from "./exit";
import type { AskFacts, InboxMark } from "./facts";
import { stageOf, type Verdict } from "./stage";

const latestSeq = (facts: AskFacts, { cause }: Verdict) => {
  if (cause === undefined) {
    return facts.ask.event.seq;
  }
  const causeSeq =
    cause._tag === "unlinked" ? (facts.unlinkedSeq ?? 0) : cause.event.seq;
  return Math.max(facts.ask.event.seq, causeSeq);
};

export const itemOf = (
  facts: AskFacts,
  mark: InboxMark | undefined,
  now: number
): Option.Option<InboxItem> => {
  const verdict = stageOf(facts, mark, now);
  const { stage, shownAs, cause } = verdict;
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
    unread: (mark?.seenSeq ?? -1) < latestSeq(facts, verdict),
  });
};
