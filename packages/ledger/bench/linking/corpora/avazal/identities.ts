import type { FixtureEvent } from "../../../fixtures/fixture-event";
import type { Corpus } from "../../corpus";
import { AVAZAL_ORG } from "./events";

type Identities = Pick<Corpus, "actors" | "people">;

const botSuffix = /\[bot\]$/u;
const unsafeId = /[^a-z0-9_-]/gu;
const handle = (actor: string) =>
  (actor.split(":").at(-1) ?? actor).replace(botSuffix, "");

const personId = (actor: string) =>
  `per_${handle(actor).toLowerCase().replace(unsafeId, "-")}`;

export const identities = (events: readonly FixtureEvent[]): Identities => {
  const keys = [
    ...new Set(events.flatMap(({ input }) => input.actor ?? [])),
  ].sort();
  const byPerson = Map.groupBy(keys, personId);
  return {
    actors: keys.map((actor) => ({
      actor,
      hints: { displayName: handle(actor) },
      orgId: AVAZAL_ORG,
      personId: personId(actor),
    })),
    people: [...byPerson].map(([id, actorKeys]) => ({
      actorKeys,
      displayName: handle(actorKeys[0] ?? id),
      orgId: AVAZAL_ORG,
      personId: id,
      verifiedEmails: [],
    })),
  };
};
