import {
  type FixtureEvent,
  type FixtureSource,
  fixtureEvent,
} from "../fixture-event";

export type Draft = Parameters<typeof fixtureEvent>[4];

export type Writer = (
  kind: string,
  source: FixtureSource,
  at: number,
  draft: Draft
) => FixtureEvent;

export const writerFor =
  (org: number, id: string): Writer =>
  (kind, source, at, draft) =>
    fixtureEvent(org, source, `${id}-${kind}`, at, draft, []);
