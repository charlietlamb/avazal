import { DateTime, Option, Order } from "effect";
import { THREAD_TYPES } from "../asks/cues/ask-cues";
import { resolveCueOf } from "../asks/cues/resolve-cues";
import { isAgentEvent } from "../schema/agent-actor";
import type { AskChain } from "../schema/inbox";
import type { LedgerEvent } from "../schema/ledger-event";
import type { AskFacts, OpenAsk } from "./facts";
import { byEventTime, type Finish, tellingOf } from "./finish";
import { parkedOn } from "./parked";

export interface Membership {
  readonly chain: AskChain;
  readonly seq: number;
  readonly untilSeq?: number;
}

export interface ThreadEvent {
  readonly customerOnly?: boolean;
  readonly data: Readonly<Record<string, unknown>>;
  readonly event: LedgerEvent;
  readonly judgedReply?: true;
  readonly sourceKind?: string;
  readonly withdrawalOnly?: boolean;
}

export interface ClearFacts extends AskFacts {
  readonly judgedReplies?: ReadonlySet<string>;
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
  { event, data, customerOnly, sourceKind, withdrawalOnly }: ThreadEvent
) => {
  if (
    customerOnly ||
    (ask.reason === "issue" && event.sourceId !== ask.event.sourceId)
  ) {
    return;
  }
  const cue = resolveCueOf(
    {
      kind: ask.kind,
      addressee: ask.addressee.actor,
      asker: ask.asker.actor,
      reason: ask.reason,
      eventType: ask.event.type,
    },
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
      sourceKind,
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
  ) => boolean = () => true,
  allowAfterFinish = false
) => {
  const lifecycle =
    thread.nativeLifecycle ??
    (ask.kind === "reply" || ask.reason === "issue" ? thread : undefined);
  for (const entry of thread.events) {
    const { event } = entry;
    const by = resolveBy(ask, thread, addressee, entry);
    if (
      by !== undefined &&
      accepts(by, event) &&
      (allowAfterFinish || finishBefore(ask, lifecycle, event) === undefined)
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

const finishBefore = (
  ask: OpenAsk,
  lifecycle: Lifecycle | undefined,
  event: Pick<LedgerEvent, "occurredAt" | "seq">
): Finish | undefined => {
  if (!lifecycle?.finishes.length) {
    return;
  }
  const before = Order.lessThan(byEventTime);
  return tellingOf(
    ask.event,
    lifecycle.finishes.filter((finish) => before(finish.event, event)),
    lifecycle.reopens.filter((reopen) => before(reopen, event)),
    [],
    true
  ).finish;
};

const tellingPosts = (
  ask: OpenAsk,
  thread: Thread,
  addressee: ReturnType<typeof isAddressee>,
  answered: boolean,
  accepts: (event: LedgerEvent) => boolean
) => {
  if (thread.nativeLifecycle && !answered) {
    return [];
  }
  return thread.events.flatMap((entry) => {
    const { event, data, customerOnly, withdrawalOnly } = entry;
    if (customerOnly || withdrawalOnly || !accepts(event)) {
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
        resolveBy(ask, thread, addressee, entry) === "teammate")
      ? [event]
      : [];
  });
};

export const factsOf = (ask: OpenAsk, thread: Thread): ClearFacts => {
  const addressee = isAddressee(ask, thread);
  const ordinaryAnswer = answerOf(ask, thread, addressee);
  const lifecycle = thread.nativeLifecycle ?? thread;
  const ranges = [...thread.memberships].sort((a, b) => b.seq - a.seq);
  const judgedReplies = new Set(
    thread.events.flatMap(({ event, judgedReply }) =>
      judgedReply ? [event.id] : []
    )
  );
  const customerPromises = customerEvents(
    thread,
    addressee,
    "promisesCustomerUpdate"
  );
  const customerDeliveries = customerEvents(
    thread,
    addressee,
    "deliversCustomerUpdate"
  );
  const productionFinishes = thread.finishes.filter(
    (finish) => finish.confirmedProduction
  );
  const certainClear =
    (ask.kind === "reply" || ask.reason === "issue") &&
    lifecycle.finishes.length > 0
      ? tellingOf(ask.event, lifecycle.finishes, lifecycle.reopens, [], true)
          .finish
      : undefined;
  const after = Order.greaterThan(byEventTime);
  const derive = (
    effective: ReturnType<typeof answerOf>,
    accepts: (event: LedgerEvent) => boolean,
    promise?: LedgerEvent
  ): ClearFacts => {
    const answer = promise
      ? { by: "answered" as const, event: promise }
      : effective;
    const sinceAnswer = answer && ranges.find(since(answer.event.seq));
    const atAnswer = answer && ranges.find(liveAt(answer.event.seq));
    const { finish, told, reopened } = tellingOf(
      answer?.event ?? ask.event,
      promise ? productionFinishes : lifecycle.finishes,
      promise ? [] : lifecycle.reopens,
      promise
        ? customerDeliveries.filter(accepts)
        : tellingPosts(ask, thread, addressee, answer !== undefined, accepts)
    );
    return {
      ask,
      customerUpdate: promise ? true : undefined,
      answer,
      clearFinish: answer ? undefined : certainClear,
      chain: thread.chain,
      chainAtAnswer: atAnswer?.chain,
      chainSinceAnswer: sinceAnswer?.chain,
      finish,
      judgedReplies,
      told,
      toldByTeammate: told && !addressee(told.actor) ? true : undefined,
      reopened,
      request: thread.request,
      unlinkedSeq:
        thread.chain === undefined ? sinceAnswer?.untilSeq : undefined,
    };
  };
  const replayPromise = (
    promise: LedgerEvent,
    accepts: (event: LedgerEvent) => boolean
  ) => {
    const resumed = derive(undefined, accepts, promise);
    const superseding = answerOf(
      ask,
      thread,
      addressee,
      (by, event) =>
        (by !== "answered" || judgedReplies.has(event.id)) && accepts(event),
      true
    );
    return superseding &&
      (resumed.told === undefined || after(resumed.told, superseding.event))
      ? derive(superseding, accepts)
      : resumed;
  };
  const current = (
    effective: ReturnType<typeof answerOf>,
    accepts: (event: LedgerEvent) => boolean,
    withUndo = false
  ) => {
    const facts = derive(effective, accepts);
    if (effective?.by === "withdrawn") {
      return facts;
    }
    const told =
      !facts.reopened && facts.chain && parkedOn(facts)
        ? facts.told
        : undefined;
    const cleared =
      effective &&
      (effective.by === "teammate" ||
        (ask.kind === "reply" && !parkedOn(facts)))
        ? effective.event
        : told;
    const promise = customerPromises.find(
      (event) =>
        accepts(event) &&
        (cleared === undefined || !after(event, cleared)) &&
        finishBefore(ask, lifecycle, event) === undefined
    );
    if (!promise) {
      return facts;
    }
    return withUndo
      ? replayPromise(promise, accepts)
      : derive(effective, accepts, promise);
  };
  const initial = current(ordinaryAnswer, () => true);
  return {
    ...initial,
    ...(ask.kind === "reply"
      ? {
          afterKeep: (seq: number, at?: DateTime.Utc) => {
            const anchor = at
              ? { seq, occurredAt: at }
              : thread.events.find(({ event }) => event.seq === seq)?.event;
            if (!anchor) {
              return;
            }
            const accepts = (event: LedgerEvent) => after(event, anchor);
            const promise = customerPromises.find(
              (event) =>
                !accepts(event) &&
                finishBefore(ask, lifecycle, event) === undefined &&
                (initial.answer?.event.id === event.id ||
                  productionFinishes.some(
                    (finish) =>
                      after(finish.event, event) && !accepts(finish.event)
                  ))
            );
            if (promise) {
              return replayPromise(promise, accepts);
            }
            const answerBeforeTell =
              finishBefore(ask, lifecycle, anchor) !== undefined;
            const effective = answerOf(
              ask,
              thread,
              addressee,
              (by, event) =>
                accepts(event) ||
                (answerBeforeTell && by === "answered" && !after(event, anchor))
            );
            return current(effective, accepts, true);
          },
        }
      : {}),
  };
};
