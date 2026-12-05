import type { FixtureEvent } from "../fixture-event";
import { hardActorTruths, hardPeople } from "./hard-actors";
import type { Built } from "./hard-built";
import { buildItem } from "./hard-item";
import { planOf } from "./hard-plan";
import { buildShared } from "./hard-shared";
import { buildShowcase } from "./hard-showcase";
import { factsOf } from "./shared-facts";

export type HardCategory =
  | "explicit-url"
  | "closing-key"
  | "caption-pr"
  | "paraphrase-ticket"
  | "long-thread"
  | "agent-session"
  | "no-evidence";

export type DecoyKind =
  | "pr-number"
  | "ticket-wording"
  | "thread-topic"
  | "hedged-mention";

export type FixtureSplit = "dev" | "test" | "holdout" | "showcase";

export interface HardWorkItem {
  readonly anchors: {
    readonly pr?: string;
    readonly session?: string;
    readonly thread?: string;
    readonly ticket?: string;
  };
  readonly category: HardCategory;
  readonly decoy: boolean;
  readonly decoyKind?: DecoyKind;
  readonly events: readonly string[];
  readonly id: string;
  readonly lookalikeOf?: string;
  readonly orgId: string;
  readonly split: FixtureSplit;
  readonly subjects: readonly string[];
}

export interface HardLink {
  readonly evidence:
    | "url"
    | "key"
    | "closing-word"
    | "branch"
    | "caption-number"
    | "paraphrase"
    | "thread"
    | "session-payload"
    | "none";
  readonly from: string;
  readonly to: string;
  readonly workItem: string;
}

export interface HardPerson {
  readonly actorKeys: readonly string[];
  readonly displayName: string;
  readonly orgId: string;
  readonly personId: string;
  readonly verifiedEmails: readonly string[];
}

export type SharedKind = "standup" | "multi-thread" | "deploy";

export interface HardShared {
  readonly events: readonly string[];
  readonly items: readonly string[];
  readonly kind: SharedKind;
  readonly orgId: string;
  readonly split: FixtureSplit;
  readonly subject: string;
}

export interface HardActorTruth {
  readonly actor: string;
  readonly hints: {
    readonly displayName?: string;
    readonly email?: string;
    readonly emailVerifiedBy?: "provider" | "self-asserted";
  };
  readonly orgId: string;
  readonly personId: string | null;
}

const DEFAULT_WORK_ITEMS = 400;

const byTime = (a: FixtureEvent, b: FixtureEvent) =>
  a.input.occurredAt.localeCompare(b.input.occurredAt) ||
  a.input.idempotencyKey.localeCompare(b.input.idempotencyKey);

export const makeHardSet = (options: { workItems?: number } = {}) => {
  const items = Array.from(
    { length: options.workItems ?? DEFAULT_WORK_ITEMS },
    (_, n) => ({ plan: planOf(n), built: buildItem(n) })
  );
  const built = [...items.flatMap((item) => item.built), ...buildShowcase()];
  const shared = buildShared(
    items.map(({ plan, built: [real] }) => factsOf(plan, real as Built))
  );
  const events = [
    ...built.flatMap((item) => item.events),
    ...shared.flatMap((item) => item.events),
  ].sort(byTime);
  const actors = new Set(
    events.flatMap(({ input }) => (input.actor ? [input.actor] : []))
  );
  return {
    events,
    workItems: built.map((item) => item.workItem),
    shared: shared.map((item) => item.shared),
    links: built.flatMap((item) => item.links),
    people: hardPeople(),
    actors: hardActorTruths(actors),
  };
};
