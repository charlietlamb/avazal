import type { LinkInput } from "../../src/links/link-input";
import type { FixtureEvent } from "../fixtures/fixture-event";

const eventIdOf = (seq: number) => `evt_${seq.toString(36).padStart(26, "0")}`;

export interface InputOptions {
  readonly firstSeq?: number;
  readonly keepRefs?: boolean;
}

const toLinkInput = (
  event: FixtureEvent,
  seq: number,
  keepRefs = false
): LinkInput => ({
  id: eventIdOf(seq),
  seq,
  organizationId: event.orgId,
  type: event.input.type,
  subject: event.input.subject,
  actor: event.input.actor,
  occurredAt: event.input.occurredAt,
  title: event.input.title,
  text: event.input.text,
  url: event.input.url,
  data: event.input.data,
  refs: keepRefs
    ? event.input.refs?.filter(
        (_, index) => event.refBasis[index] !== "derived"
      )
    : [],
});

export const toLinkInputs = (
  events: Iterable<FixtureEvent>,
  options: InputOptions = {}
) => {
  const inputs: LinkInput[] = [];
  const byKey = new Map<string, LinkInput>();
  let seq = options.firstSeq ?? 1;
  for (const event of events) {
    const input = toLinkInput(event, seq, options.keepRefs);
    inputs.push(input);
    byKey.set(event.input.idempotencyKey, input);
    seq += 1;
  }
  return { inputs, byKey };
};
