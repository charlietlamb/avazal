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
  readonly judge: boolean;
  readonly writes: readonly AskWrite[];
}

const NOTHING: AskPlan = { writes: [], judge: false };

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

const resolvesJudged = ({ event, open }: PlanInput) =>
  open.some((ask) =>
    Option.exists(
      resolveCueOf(ask, event),
      (cue) => cue.judge._tag === "required"
    )
  );

export const planAsks = (input: PlanInput): AskPlan => {
  const asker = input.event.actor;
  if (asker === undefined || isAgentActor(asker)) {
    return NOTHING;
  }
  const judged = targetsOf(input, asker).map((target) => ({
    ...target,
    verdict: input.verdict(target.cue),
  }));
  return {
    writes: judged
      .filter(({ verdict }) => verdict === true)
      .flatMap(({ cue, addressee }) =>
        Option.toArray(writeOf(input, asker, cue, addressee))
      ),
    judge:
      judged.some(({ verdict }) => verdict === "judge") ||
      resolvesJudged(input),
  };
};
