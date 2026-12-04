import { Schema } from "effect";
import { EventInput } from "../../src/event";

const sources = ["github", "slack", "agent", "generic"] as const;
export type FixtureSource = (typeof sources)[number];
type RefBasis = "asserted" | "derived" | "verified";
type EventDraft = Omit<
  typeof EventInput.Encoded,
  "idempotencyKey" | "occurredAt" | "refs"
>;
interface FixtureRef {
  readonly basis: RefBasis;
  readonly rel: string;
  readonly to: string;
}

export const FIXTURE_ORG_COUNT = 100;
export const FIXTURE_AS_OF = "2026-06-30T23:59:59.999Z";
export const FIXTURE_TODAY_START = "2026-06-30T00:00:00.000Z";
export const FIXTURE_SEARCH_QUERY = "checkout timeout";

export const orgId = (org: number) => `org_fixture_${org}`;
export const FIXTURE_HOT_ORG_ID = orgId(0);

export interface FixtureEvent {
  readonly input: EventInput;
  readonly orgId: string;
  readonly refBasis: readonly RefBasis[];
  readonly source: FixtureSource;
  readonly sourceId: string;
}

const decodeEvent = Schema.decodeUnknownSync(EventInput);

export const fixtureEvent = (
  org: number,
  source: FixtureSource,
  key: string,
  timestamp: number,
  draft: EventDraft,
  refs: readonly FixtureRef[] = []
): FixtureEvent => ({
  orgId: orgId(org),
  source,
  sourceId: `src_${(org * sources.length + sources.indexOf(source))
    .toString(36)
    .padStart(26, "0")}`,
  input: decodeEvent({
    ...draft,
    idempotencyKey: key,
    occurredAt: new Date(timestamp).toISOString(),
    refs: refs.map(({ to, rel }) => ({ to, rel })),
  }),
  refBasis: refs.map(({ basis }) => basis),
});

export const ref = (
  to: string,
  rel: string,
  basis: RefBasis = "asserted"
): FixtureRef => ({ to, rel, basis });

export interface FixtureEventKey {
  readonly idempotencyKey: string;
  readonly subject: EventInput["subject"];
  readonly type: EventInput["type"];
}

export const eventKey = ({ input }: FixtureEvent): FixtureEventKey => ({
  subject: input.subject,
  type: input.type,
  idempotencyKey: input.idempotencyKey ?? "",
});
