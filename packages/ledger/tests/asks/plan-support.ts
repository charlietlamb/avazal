import { Option } from "effect";
import { verdictOf } from "../../src/asks/ask-batch";
import { type OpenAsk, planAsks, type Verdict } from "../../src/asks/ask-plan";
import type { CueEvent } from "../../src/asks/cues/addressees";

export const ORG = "org_plan";
export const ROOT = "slack:C1/1.000";
export const MAYA = "slack:user:T1:UMAYA";
export const DAN = "slack:user:T1:UDAN";
export const PR = "github:acme/app/pull/1192";
export const ADA = "github:user:ada";
export const GRACE = "github:user:grace";

export const event = (fields: Partial<CueEvent>): CueEvent => ({
  id: "evt_1",
  type: "slack.message.posted",
  subject: ROOT,
  actor: MAYA,
  occurredAt: new Date("2026-12-06T10:00:00Z"),
  data: {},
  ...fields,
});

interface Context {
  readonly channelAsk?: OpenAsk;
  readonly judge?: boolean;
  readonly lastSpeaker?: string;
  readonly open?: readonly OpenAsk[];
  readonly root?: string;
  readonly rootAuthor?: string;
  readonly verdict?: Verdict;
}

export const plan = (input: CueEvent, context: Context = {}) =>
  planAsks({
    orgId: ORG,
    channelAsk: context.channelAsk,
    event: input,
    root: context.root ?? input.subject,
    rootAuthor: Option.fromNullable(context.rootAuthor),
    lastSpeaker: Option.fromNullable(context.lastSpeaker),
    open: context.open ?? [],
    verdict: context.verdict ?? verdictOf(context.judge ?? false),
  });

export const addressees = (result: ReturnType<typeof plan>) =>
  result.writes.map((write) => write.addressee);

export const mention = (...users: string[]) =>
  event({ data: { teamId: "T1", mentions: users } });

export const review = (actor: string, reviewer: string) =>
  event({
    type: "github.pull_request.review_requested",
    subject: PR,
    actor,
    data: { requestedReviewer: reviewer },
  });
