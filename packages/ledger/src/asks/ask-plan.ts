import { Option } from "effect";
import { isAgentActor, isAgentEvent } from "../schema/agent-actor";
import type { AskId } from "../schema/ids";
import type { AskKind, AskReason } from "../schema/inbox";
import { askIdOf } from "./ask-id";
import { addresseesOf, type CueEvent } from "./cues/addressees";
import type { AskCue } from "./cues/ask-cue";
import { askCuesFor } from "./cues/ask-cues";
import { resolveCueOf } from "./cues/resolve-cues";

export interface OpenAsk {
  readonly addressee: string;
  readonly asker: string;
  readonly firstEventId: string;
  readonly id: AskId;
  readonly kind: AskKind;
  readonly lastAskedAt: Date;
  readonly lastEventId: string;
  readonly root: string;
  readonly seq: number;
}

export interface AskWrite extends Omit<OpenAsk, "seq"> {
  readonly closes: Option.Option<number>;
  readonly reason: AskReason;
}

export type Verdict = (cue: AskCue) => boolean | "judge";

export interface PlanInput {
  readonly adjacentAsk?: OpenAsk;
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
}

export interface AskPlan {
  readonly asksJudged: boolean;
  readonly judge: boolean;
  readonly resolve: Option.Option<ResolveSubject>;
  readonly targeted: boolean;
  readonly writes: readonly AskWrite[];
}

const NOTHING: AskPlan = {
  writes: [],
  asksJudged: false,
  resolve: Option.none(),
  judge: false,
  targeted: false,
};

const implicit = (cue: AskCue) => cue.addressing._tag === "RootAuthor";

const targetsOf = (input: PlanInput, asker: string) => {
  const { event, root, rootAuthor, lastSpeaker } = input;
  const seen = new Set([asker]);
  const named = askCuesFor(event.type, root !== event.subject).map((cue) => ({
    cue,
    found: addresseesOf(event, cue.addressing, rootAuthor),
  }));
  const directed =
    Option.exists(lastSpeaker, isAgentActor) ||
    named.some(({ cue, found }) => !implicit(cue) && found.length > 0);
  return named.flatMap(({ cue, found }) =>
    (directed && implicit(cue) ? [] : found)
      .filter((addressee) => !(seen.has(addressee) || isAgentActor(addressee)))
      .map((addressee) => {
        seen.add(addressee);
        return { cue, addressee };
      })
  );
};

const writeOf = (
  { orgId, event, root, open }: PlanInput,
  asker: string,
  cue: AskCue,
  addressee: string
): Option.Option<AskWrite> => {
  const current = open.find((ask) => ask.addressee === addressee);
  if (current !== undefined && current.lastAskedAt >= event.occurredAt) {
    return Option.none();
  }
  return Option.some({
    id: askIdOf(orgId, root, addressee),
    root,
    addressee,
    asker,
    kind: cue.kind,
    reason: cue.reason,
    firstEventId: current?.firstEventId ?? event.id,
    lastEventId: event.id,
    lastAskedAt: event.occurredAt,
    closes: Option.fromNullable(current?.seq),
  });
};

const judgedResolve = ({ event, open, root }: PlanInput) =>
  Option.firstSomeOf(
    open
      .filter((ask) => ask.lastAskedAt < event.occurredAt)
      .sort((a, b) => b.lastAskedAt.getTime() - a.lastAskedAt.getTime())
      .map((ask) =>
        Option.flatMap(
          resolveCueOf(ask, event),
          ({ judge }): Option.Option<ResolveSubject> => {
            if (judge._tag === "required") {
              return Option.some({ ask, questions: [judge.question] });
            }
            const customerThreadReply =
              event.sourceKind === "slack" &&
              event.type === "slack.message.posted" &&
              root === ask.root &&
              event.subject !== root &&
              event.actor === ask.addressee;
            return customerThreadReply
              ? Option.some({ ask, questions: CUSTOMER_UPDATE_QUESTIONS })
              : Option.none();
          }
        )
      )
  );

export const planAsks = (input: PlanInput): AskPlan => {
  const asker = input.event.actor;
  if (asker === undefined || isAgentEvent(input.event)) {
    return NOTHING;
  }
  const judged = targetsOf(input, asker).flatMap(({ cue, addressee }) =>
    Option.toArray(writeOf(input, asker, cue, addressee)).map((write) => ({
      write,
      verdict: input.verdict(cue),
    }))
  );
  const asksJudged = judged.some(({ verdict }) => verdict === "judge");
  const resolve = Option.orElse(judgedResolve(input), () => {
    const ask = input.adjacentAsk;
    return ask === undefined
      ? Option.none()
      : judgedResolve({ ...input, open: [ask] });
  });
  return {
    writes: judged
      .filter(({ verdict }) => verdict === true)
      .map(({ write }) => write),
    asksJudged,
    resolve,
    judge: asksJudged || Option.isSome(resolve),
    targeted: judged.length > 0,
  };
};
