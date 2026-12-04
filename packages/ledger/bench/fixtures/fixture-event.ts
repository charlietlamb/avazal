import { Schema } from "effect";
import { type Basis, EventInput } from "../../src/event";

const sources = ["github", "slack", "agent", "generic"] as const;
export type FixtureSource = (typeof sources)[number];
type RefBasis = typeof Basis.Type;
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
  readonly input: EventInput &
    Required<Pick<EventInput, "idempotencyKey" | "occurredAt" | "refs">>;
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
): FixtureEvent => {
  const fields = {
    idempotencyKey: key,
    occurredAt: new Date(timestamp).toISOString(),
    refs: refs.map(({ to, rel }) => ({ to, rel })),
  };
  return {
    orgId: orgId(org),
    source,
    sourceId: `src_${(org * sources.length + sources.indexOf(source))
      .toString(36)
      .padStart(26, "0")}`,
    input: { ...decodeEvent({ ...draft, ...fields }), ...fields },
    refBasis: refs.map(({ basis }) => basis),
  };
};

export const chainEventWriter =
  (org: number, prefix: string, deployAt: number, minute: number) =>
  (
    source: FixtureSource,
    kind: string,
    offset: number,
    draft: EventDraft,
    refs?: readonly FixtureRef[]
  ) =>
    fixtureEvent(
      org,
      source,
      `${prefix}-${kind}`,
      deployAt + offset * minute,
      draft,
      refs
    );

export type ChainEventWriter = ReturnType<typeof chainEventWriter>;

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
  idempotencyKey: input.idempotencyKey,
});
