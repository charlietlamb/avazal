import { DateTime, Option } from "effect";
import { THREAD_TYPES } from "../asks/cues/ask-cues";
import { resolveCueOf } from "../asks/cues/resolve-cues";
import type { AskChain } from "../schema/inbox";
import type { LedgerEvent } from "../schema/ledger-event";
import type { AskFacts, OpenAsk } from "./facts";
import type { Finish } from "./finish";

export interface Membership {
  readonly chain: AskChain;
  readonly seq: number;
  readonly untilSeq?: number;
}

export interface ThreadEvent {
  readonly data: Readonly<Record<string, unknown>>;
  readonly event: LedgerEvent;
}

export interface Thread {
  readonly chain?: AskChain;
  readonly events: readonly ThreadEvent[];
  readonly finish?: Finish;
  readonly judged: ReadonlySet<string>;
  readonly memberships: readonly Membership[];
  readonly reopens: readonly LedgerEvent[];
  readonly request?: boolean;
}

export const judgedKey = (event: string, question: string) =>
  `${event}:${question}`;

const answerOf = (ask: OpenAsk, thread: Thread) => {
  const parties = {
    kind: ask.kind,
    addressee: ask.addressee.actor,
    asker: ask.asker.actor,
  };
  for (const { event, data } of thread.events) {
    const cue = resolveCueOf(parties, {
      id: event.id,
      type: event.type,
      subject: event.subject,
      ...(event.actor === undefined ? {} : { actor: event.actor }),
      occurredAt: DateTime.toDate(event.occurredAt),
      data,
    });
    if (
      Option.isSome(cue) &&
      (cue.value.judge._tag === "none" ||
        thread.judged.has(judgedKey(event.id, cue.value.judge.question)))
    ) {
      return { by: cue.value.resolvedAs, event };
    }
  }
};

const liveAt = (seq: number) => (membership: Membership) =>
  membership.seq <= seq &&
  (membership.untilSeq === undefined || membership.untilSeq > seq);

const since = (seq: number) => (membership: Membership) =>
  membership.untilSeq === undefined || membership.untilSeq > seq;

const firstAfter = (
  events: readonly LedgerEvent[],
  seq: number,
  keep: (event: LedgerEvent) => boolean = () => true
) => events.find((event) => event.seq > seq && keep(event));

export const factsOf = (ask: OpenAsk, thread: Thread): AskFacts => {
  const answer = answerOf(ask, thread);
  const answeredAt = answer?.event.seq ?? ask.event.seq;
  const finish =
    thread.finish && thread.finish.event.seq > answeredAt
      ? thread.finish
      : undefined;
  const ranges = [...thread.memberships].sort((a, b) => b.seq - a.seq);
  const sinceAnswer = answer && ranges.find(since(answer.event.seq));
  const atAnswer = answer && ranges.find(liveAt(answer.event.seq));
  const told =
    finish &&
    firstAfter(
      thread.events.map(({ event }) => event),
      finish.event.seq,
      (event) =>
        event.actor === ask.addressee.actor && THREAD_TYPES.includes(event.type)
    );
  const reopened = told && firstAfter(thread.reopens, told.seq);
  return {
    ask,
    ...(answer ? { answer } : {}),
    ...(thread.chain ? { chain: thread.chain } : {}),
    ...(atAnswer ? { chainAtAnswer: atAnswer.chain } : {}),
    ...(sinceAnswer ? { chainSinceAnswer: sinceAnswer.chain } : {}),
    ...(finish ? { finish } : {}),
    ...(told ? { told } : {}),
    ...(reopened ? { reopened } : {}),
    ...(thread.request === undefined ? {} : { request: thread.request }),
    ...(thread.chain === undefined && sinceAnswer?.untilSeq !== undefined
      ? { unlinkedSeq: sinceAnswer.untilSeq }
      : {}),
  };
};
