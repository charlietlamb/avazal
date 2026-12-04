import { eventKey, type FixtureEvent } from "./fixture-event";

const link = (from: FixtureEvent, to: FixtureEvent, rel: string) => {
  const index = from.input.refs.findIndex(
    (reference) => reference.to === to.input.subject && reference.rel === rel
  );
  const basis = from.refBasis[index];
  if (!basis) {
    throw new Error(
      `Missing fixture edge: ${from.input.idempotencyKey} ${rel} ${to.input.idempotencyKey}`
    );
  }
  return { from: eventKey(from), to: eventKey(to), rel, basis };
};

interface PathEvents {
  readonly commit: FixtureEvent;
  readonly deploy: FixtureEvent;
  readonly pr: FixtureEvent;
  readonly session: FixtureEvent | undefined;
  readonly ticket: FixtureEvent;
}

export const makePaths = ({
  deploy,
  pr,
  commit,
  session,
  ticket,
}: PathEvents) => ({
  provenance: [
    link(deploy, pr, "contains"),
    ...(session
      ? [link(pr, session, "from"), link(session, ticket, "for")]
      : [link(pr, ticket, "fixes")]),
  ],
  commit: [link(deploy, commit, "contains")],
});
