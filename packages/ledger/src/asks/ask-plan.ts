import { Option } from "effect";
import { isAgentActor } from "../schema/agent-actor";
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
  readonly event: CueEvent;
  readonly open: readonly OpenAsk[];
  readonly orgId: string;
  readonly root: string;
  readonly rootAuthor: Option.Option<string>;
  readonly verdict: Verdict;
}

export interface AskPlan {
  readonly asksJudged: boolean;
  readonly judge: boolean;
  readonly resolve: Option.Option<{
    readonly ask: OpenAsk;
    readonly question: "answers" | "withdraws";
  }>;
  readonly standing: readonly { readonly ask: OpenAsk; readonly cue: AskCue }[];
  readonly writes: readonly AskWrite[];
}

const NOTHING: AskPlan = {
  writes: [],
  asksJudged: false,
  standing: [],
  resolve: Option.none(),
  judge: false,
};

const targetsOf = (input: PlanInput, asker: string) => {
  const { event, root, rootAuthor } = input;
  const seen = new Set([asker]);
  return askCuesFor(event.type, root !== event.subject).flatMap((cue) =>
    addresseesOf(event, cue.addressing, rootAuthor)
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
  if (
    current !== undefined &&
    (current.lastEventId === event.id || current.lastAskedAt > event.occurredAt)
  ) {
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

const standingOf = ({ event, open }: PlanInput, addressee: string) =>
  Option.fromNullable(
    open.find(
      (ask) =>
        ask.addressee === addressee &&
        ask.firstEventId === event.id &&
        ask.lastEventId === event.id
    )
  );

const judgedResolve = ({ event, open }: PlanInput) =>
  Option.firstSomeOf(
    open
      .filter((ask) => ask.lastAskedAt < event.occurredAt)
      .sort((a, b) => b.lastAskedAt.getTime() - a.lastAskedAt.getTime())
      .map((ask) =>
        Option.flatMap(resolveCueOf(ask, event), ({ judge }) =>
          judge._tag === "required"
            ? Option.some({ ask, question: judge.question })
            : Option.none()
        )
      )
  );

export const planAsks = (input: PlanInput): AskPlan => {
  const asker = input.event.actor;
  if (asker === undefined || isAgentActor(asker)) {
    return NOTHING;
  }
  const targets = targetsOf(input, asker).map(({ cue, addressee }) => ({
    cue,
    addressee,
    verdict: input.verdict(cue),
    write: writeOf(input, asker, cue, addressee),
  }));
  const pending = targets.filter(({ verdict }) => verdict === "judge");
  const standing = pending.flatMap(({ cue, addressee }) =>
    Option.toArray(standingOf(input, addressee)).map((ask) => ({ ask, cue }))
  );
  const asksJudged =
    standing.length > 0 || pending.some(({ write }) => Option.isSome(write));
  const resolve = judgedResolve(input);
  return {
    writes: targets
      .filter(({ verdict }) => verdict === true)
      .flatMap(({ write }) => Option.toArray(write)),
    asksJudged,
    standing,
    resolve,
    judge: asksJudged || Option.isSome(resolve),
  };
};
