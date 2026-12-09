import { DateTime, Option, Order } from "effect";
import { THREAD_TYPES } from "../asks/cues/ask-cues";
import { resolveCueOf } from "../asks/cues/resolve-cues";
import { isAgentEvent } from "../schema/agent-actor";
import type { AskChain } from "../schema/inbox";
import type { LedgerEvent } from "../schema/ledger-event";
import type { AskFacts, OpenAsk } from "./facts";
import { byEventTime, type Finish, tellingOf } from "./finish";

export interface Membership {
  readonly chain: AskChain;
  readonly seq: number;
  readonly untilSeq?: number;
}

export interface ThreadEvent {
  readonly customerOnly?: boolean;
  readonly data: Readonly<Record<string, unknown>>;
  readonly event: LedgerEvent;
  readonly withdrawalOnly?: boolean;
}

export interface Lifecycle {
  readonly finishes: readonly Finish[];
  readonly reopens: readonly LedgerEvent[];
}

export interface Thread extends Lifecycle {
  readonly addressee: ReadonlySet<string>;
  readonly chain?: AskChain;
  readonly events: readonly ThreadEvent[];
  readonly judged: ReadonlySet<string>;
  readonly memberships: readonly Membership[];
  readonly nativeLifecycle?: Lifecycle;
  readonly request?: boolean;
}

export const judgedKey = (event: string, question: string) =>
  `${event}:${question}`;

const isAddressee =
  (ask: OpenAsk, thread: Thread) => (actor: string | undefined) =>
    actor !== undefined &&
    (actor === ask.addressee.actor || thread.addressee.has(actor));

const resolveBy = (
  ask: OpenAsk,
  thread: Thread,
  addressee: ReturnType<typeof isAddressee>,
  { event, data, customerOnly, withdrawalOnly }: ThreadEvent
) => {
  if (customerOnly) {
    return;
  }
  const cue = resolveCueOf(
    { kind: ask.kind, addressee: ask.addressee.actor, asker: ask.asker.actor },
    {
      id: event.id,
      type: event.type,
      subject: event.subject,
      ...(event.actor === undefined
        ? {}
        : {
            actor:
              !withdrawalOnly && addressee(event.actor)
                ? ask.addressee.actor
                : event.actor,
          }),
      occurredAt: DateTime.toDate(event.occurredAt),
      data,
    }
  );
  if (
    Option.isSome(cue) &&
    (!withdrawalOnly || cue.value.resolvedAs === "withdrawn") &&
    (cue.value.judge._tag === "none" ||
      thread.judged.has(judgedKey(event.id, cue.value.judge.question)))
  ) {
    return cue.value.resolvedAs;
  }
};

const answerOf = (
  ask: OpenAsk,
  thread: Thread,
  addressee: ReturnType<typeof isAddressee>,
  accepts: (
    by: NonNullable<ReturnType<typeof resolveBy>>,
    event: LedgerEvent
  ) => boolean = () => true
) => {
  for (const entry of thread.events) {
    const { event } = entry;
    const by = resolveBy(ask, thread, addressee, entry);
    if (
      by !== undefined &&
      accepts(by, event) &&
      answeredBeforeFinish(ask, thread, event)
    ) {
      return { by, event };
    }
  }
};

const liveAt = (seq: number) => (membership: Membership) =>
  membership.seq <= seq &&
  (membership.untilSeq === undefined || membership.untilSeq > seq);

const since = (seq: number) => (membership: Membership) =>
  membership.untilSeq === undefined || membership.untilSeq > seq;

const customerEvents = (
  thread: Thread,
  addressee: (actor: string | undefined) => boolean,
  question: "promisesCustomerUpdate" | "deliversCustomerUpdate"
) =>
  thread.events.flatMap(({ event, data, withdrawalOnly }) =>
    !withdrawalOnly &&
    event.type === "slack.message.posted" &&
    addressee(event.actor) &&
    !isAgentEvent({ ...event, data }) &&
    thread.judged.has(judgedKey(event.id, question))
      ? [event]
      : []
  );

const answeredBeforeFinish = (
  ask: OpenAsk,
  thread: Thread,
  event: LedgerEvent
) => {
  if (!thread.nativeLifecycle) {
    return true;
  }
  const beforeAnswer = Order.lessThan(byEventTime);
  return (
    tellingOf(
      ask.event,
      thread.nativeLifecycle.finishes.filter((finish) =>
        beforeAnswer(finish.event, event)
      ),
      thread.nativeLifecycle.reopens.filter((reopen) =>
        beforeAnswer(reopen, event)
      ),
      []
    ).finish === undefined
  );
};

const tellingPosts = (
  ask: OpenAsk,
  thread: Thread,
  addressee: ReturnType<typeof isAddressee>,
  answered: boolean,
  keptSeq: number
) => {
  if (thread.nativeLifecycle && !answered) {
    return [];
  }
  return thread.events.flatMap((entry) => {
    const { event, data, customerOnly, withdrawalOnly } = entry;
    if (customerOnly || withdrawalOnly) {
      return [];
    }
    if (!thread.nativeLifecycle) {
      return addressee(event.actor) && THREAD_TYPES.includes(event.type)
        ? [event]
        : [];
    }
    return event.type === "slack.message.posted" &&
      !isAgentEvent({ ...event, data }) &&
      (addressee(event.actor) ||
        (event.seq > keptSeq &&
          resolveBy(ask, thread, addressee, entry) === "teammate"))
      ? [event]
      : [];
  });
};

export const factsOf = (ask: OpenAsk, thread: Thread): AskFacts => {
  const addressee = isAddressee(ask, thread);
  const ordinaryAnswer = answerOf(ask, thread, addressee);
  const lifecycle = thread.nativeLifecycle ?? thread;
  const ranges = [...thread.memberships].sort((a, b) => b.seq - a.seq);
  const clearBefore = (answer: LedgerEvent): Finish | undefined => {
    const before = Order.lessThan(byEventTime);
    const prior = tellingOf(
      ask.event,
      lifecycle.finishes.filter(({ event }) => before(event, answer)),
      lifecycle.reopens.filter((event) => before(event, answer)),
      [],
      true
    ).finish;
    if (
      prior &&
      lifecycle.reopens.some((event) => before(prior.event, event))
    ) {
      return tellingOf(
        ask.event,
        lifecycle.finishes,
        lifecycle.reopens,
        [],
        true
      ).finish;
    }
    return prior;
  };
  const certainClear = (effective: ReturnType<typeof answerOf>) => {
    if (ask.kind !== "reply" || lifecycle.finishes.length === 0) {
      return;
    }
    return effective?.by === "answered"
      ? clearBefore(effective.event)
      : tellingOf(ask.event, lifecycle.finishes, lifecycle.reopens, [], true)
          .finish;
  };
  const promiseOf = (
    effective: ReturnType<typeof answerOf>,
    clear: Finish | undefined
  ) => {
    if (effective?.by === "withdrawn") {
      return;
    }
    const before = Order.lessThan(byEventTime);
    return customerEvents(thread, addressee, "promisesCustomerUpdate").find(
      (event) =>
        (clear === undefined || before(event, clear.event)) &&
        answeredBeforeFinish(ask, thread, event)
    );
  };
  const derive = (
    effective: ReturnType<typeof answerOf>,
    keptSeq = -1
  ): AskFacts => {
    const clear = certainClear(effective);
    const promise = promiseOf(effective, clear);
    const answer = promise
      ? { by: "answered" as const, event: promise }
      : effective;
    const sinceAnswer = answer && ranges.find(since(answer.event.seq));
    const atAnswer = answer && ranges.find(liveAt(answer.event.seq));
    const { finish, told, reopened } = tellingOf(
      answer?.event ?? ask.event,
      promise
        ? thread.finishes.filter((finish) => finish.confirmedProduction)
        : lifecycle.finishes,
      promise ? [] : lifecycle.reopens,
      promise
        ? customerEvents(thread, addressee, "deliversCustomerUpdate")
        : tellingPosts(ask, thread, addressee, answer !== undefined, keptSeq)
    );
    return {
      ask,
      customerUpdate: promise ? true : undefined,
      answer,
      clearFinish: promise ? undefined : clear,
      chain: thread.chain,
      chainAtAnswer: atAnswer?.chain,
      chainSinceAnswer: sinceAnswer?.chain,
      finish,
      told,
      toldByTeammate: told && !addressee(told.actor) ? true : undefined,
      reopened,
      request: thread.request,
      unlinkedSeq:
        thread.chain === undefined ? sinceAnswer?.untilSeq : undefined,
    };
  };
  const original = derive(ordinaryAnswer);
  return {
    ...original,
    ...(ask.kind === "reply" &&
    !original.customerUpdate &&
    (original.toldByTeammate ||
      (ordinaryAnswer && ordinaryAnswer.by !== "answered"))
      ? {
          afterKeep: (seq: number) => {
            const effective = answerOf(
              ask,
              thread,
              addressee,
              (by, event) => by === "answered" || event.seq > seq
            );
            return derive(effective, seq);
          },
        }
      : {}),
  };
};
