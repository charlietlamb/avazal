import { Option } from "effect";
import { isAgentActor, isAgentEvent } from "../schema/agent-actor";
import type { AskId } from "../schema/ids";
import type { AskKind, AskReason } from "../schema/inbox";
import { askIdOf } from "./ask-id";
import { addresseesOf, type CueEvent } from "./cues/addressees";
import type { AskCue } from "./cues/ask-cue";
import {
  ASK_CUES,
  askCuesFor,
  isLinearIntegrationIssue,
} from "./cues/ask-cues";
import { resolveCueOf } from "./cues/resolve-cues";

export interface OpenAsk {
  readonly addressee: string;
  readonly asker: string;
  readonly firstAskedAt: Date;
  readonly firstEventId: string;
  readonly id: AskId;
  readonly kind: AskKind;
  readonly lastAskedAt: Date;
  readonly lastEventId: string;
  readonly reason: AskReason;
  readonly root: string;
  readonly seq: number;
}

export interface AskWrite extends Omit<OpenAsk, "seq"> {
  readonly closes: Option.Option<number>;
}

export type Verdict = (cue: AskCue) => boolean | "judge";

export interface PlanInput {
  readonly adjacentAsk?: OpenAsk;
  readonly channelAsk?: OpenAsk;
  readonly event: CueEvent;
  readonly lastSpeaker: Option.Option<string>;
  readonly open: readonly OpenAsk[];
  readonly orgId: string;
  readonly root: string;
  readonly rootAuthor: Option.Option<string>;
  readonly verdict: Verdict;
}

export const CUSTOMER_UPDATE_QUESTIONS = [
  "promisesCustomerUpdate",
  "deliversCustomerUpdate",
] as const;

interface ResolveSubject {
  readonly ask: OpenAsk;
  readonly questions: readonly (
    | "answers"
    | "withdraws"
    | (typeof CUSTOMER_UPDATE_QUESTIONS)[number]
  )[];
  readonly subjectEventId: string;
}

export interface AskPlan {
  readonly asksJudged: boolean;
  readonly judge: boolean;
  readonly resolve: readonly ResolveSubject[];
  readonly targeted: boolean;
  readonly writes: readonly AskWrite[];
}

const NOTHING: AskPlan = {
  writes: [],
  asksJudged: false,
  resolve: [],
  judge: false,
  targeted: false,
};

const implicit = (cue: AskCue) => cue.addressing._tag === "RootAuthor";

const targetsOf = (input: PlanInput, asker: string) => {
  const { event, root, rootAuthor, lastSpeaker } = input;
  const seen = new Set<string>();
  const named = askCuesFor(event.type, root !== event.subject)
    .filter((cue) => cue.accepts?.(event) ?? true)
    .map((cue) => ({
      cue,
      found: addresseesOf(event, cue.addressing, rootAuthor),
    }));
  const directed =
    Option.exists(lastSpeaker, isAgentActor) ||
    named.some(({ cue, found }) => !implicit(cue) && found.length > 0);
  return named.flatMap(({ cue, found }) =>
    (directed && implicit(cue) ? [] : found)
      .filter(
        (addressee) =>
          (cue.selfTarget || addressee !== asker) &&
          !seen.has(addressee) &&
          !isAgentActor(addressee)
      )
      .map((addressee) => {
        seen.add(addressee);
        return { cue, addressee };
      })
  );
};

const isOpenWork = ({ reason }: Pick<OpenAsk, "reason">) =>
  reason === "pr" || reason === "issue";

const laneOf = (cue: AskCue, asker: string) => {
  if (cue.reason === "issue") {
    return "linear.issue";
  }
  if (cue.reason === "pr") {
    return cue.type === "github.review.changes_requested"
      ? `${cue.type}:${asker}`
      : "github.pull_request.opened";
  }
  return;
};

const writeOf = (
  { orgId, event, root, open }: PlanInput,
  asker: string,
  cue: AskCue,
  addressee: string
): Option.Option<AskWrite> => {
  const lane = laneOf(cue, asker);
  const id = askIdOf(orgId, root, addressee, lane);
  const current = open.find((ask) =>
    lane === undefined
      ? ask.addressee === addressee && !isOpenWork(ask)
      : ask.id === id
  );
  if (current !== undefined && current.lastAskedAt >= event.occurredAt) {
    return Option.none();
  }
  return Option.some({
    id: current?.id ?? id,
    root,
    addressee,
    asker,
    kind: cue.kind,
    reason: cue.reason,
    firstAskedAt: current?.firstAskedAt ?? event.occurredAt,
    firstEventId: current?.firstEventId ?? event.id,
    lastEventId: event.id,
    lastAskedAt: event.occurredAt,
    closes: Option.fromNullable(current?.seq),
  });
};

const customerReply = ({ event, root }: PlanInput, ask: OpenAsk) =>
  ask.kind === "reply" &&
  event.sourceKind === "slack" &&
  event.type === "slack.message.posted" &&
  root === ask.root &&
  event.subject !== root &&
  event.actor === ask.addressee;

const resolveOf = (
  input: PlanInput,
  ask: OpenAsk
): Option.Option<ResolveSubject> =>
  Option.flatMap(resolveCueOf(ask, input.event), ({ judge }) => {
    if (judge._tag === "required") {
      return Option.some({
        ask,
        questions: [judge.question],
        subjectEventId: ask.lastEventId,
      });
    }
    return customerReply(input, ask)
      ? Option.some({
          ask,
          questions: CUSTOMER_UPDATE_QUESTIONS,
          subjectEventId: ask.lastEventId,
        })
      : Option.none();
  });

const slackMentions = ASK_CUES.find(
  ({ addressing }) => addressing._tag === "Mentions"
)?.addressing;

const judgedResolve = (input: PlanInput) => {
  const eligible = input.open.filter(
    (ask) => !isOpenWork(ask) && ask.lastAskedAt < input.event.occurredAt
  );
  if (input.event.sourceKind !== "slack" || eligible.length <= 1) {
    return Option.firstSomeOf(
      eligible
        .sort((a, b) => b.lastAskedAt.getTime() - a.lastAskedAt.getTime())
        .map((ask) => resolveOf(input, ask))
    );
  }
  const own = eligible.find((ask) => ask.addressee === input.event.actor);
  if (own !== undefined) {
    return resolveOf(input, own);
  }
  const addressed = slackMentions
    ? addresseesOf(input.event, slackMentions, Option.none())
    : [];
  const targets = eligible.filter((ask) =>
    addressed.includes(
      ask.asker === input.event.actor ? ask.addressee : ask.asker
    )
  );
  const [only] = targets;
  return targets.length === 1 && only !== undefined
    ? resolveOf(input, only)
    : Option.none();
};

const customerResolve = (input: PlanInput): Option.Option<ResolveSubject> =>
  Option.map(
    Option.fromNullable(
      input.open.find(
        (ask) =>
          ask.firstAskedAt < input.event.occurredAt && customerReply(input, ask)
      )
    ),
    (ask) => ({
      ask,
      questions: CUSTOMER_UPDATE_QUESTIONS,
      subjectEventId:
        input.event.occurredAt <= ask.lastAskedAt
          ? ask.firstEventId
          : ask.lastEventId,
    })
  );

const resolveSubjects = (input: PlanInput) => {
  const primary = Option.map(
    Option.fromNullable(input.channelAsk),
    (ask): ResolveSubject => ({
      ask,
      questions: ["answers"],
      subjectEventId: ask.lastEventId,
    })
  ).pipe(
    Option.orElse(() => judgedResolve(input)),
    Option.orElse(() => {
      const ask = input.adjacentAsk;
      return ask === undefined
        ? Option.none()
        : judgedResolve({ ...input, open: [ask] });
    })
  );
  const customer = Option.filter(
    customerResolve(input),
    ({ ask }) => !Option.exists(primary, (subject) => subject.ask.id === ask.id)
  );
  return [...Option.toArray(primary), ...Option.toArray(customer)];
};

export const planAsks = (input: PlanInput): AskPlan => {
  const { actor: asker, sourceKind, type } = input.event;
  if (
    asker === undefined ||
    (isAgentEvent(input.event) &&
      !(sourceKind === "linear" && isLinearIntegrationIssue(type, asker)))
  ) {
    return NOTHING;
  }
  const judged = targetsOf(input, asker).flatMap(({ cue, addressee }) =>
    Option.toArray(writeOf(input, asker, cue, addressee)).map((write) => ({
      write,
      verdict: input.verdict(cue),
    }))
  );
  const asksJudged = judged.some(({ verdict }) => verdict === "judge");
  const resolve = resolveSubjects(input);
  return {
    writes: judged
      .filter(({ verdict }) => verdict === true)
      .map(({ write }) => write),
    asksJudged,
    resolve,
    judge: asksJudged || resolve.length > 0,
    targeted: judged.some(({ write }) => !isOpenWork(write)),
  };
};
