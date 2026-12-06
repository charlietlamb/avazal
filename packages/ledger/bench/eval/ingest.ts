import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { Directory } from "../../src/api/directory";
import { PersonId } from "../../src/schema/ids";
import type { Member } from "../../src/schema/settings";
import { append, atNextSeq, seedSource } from "../../tests/support/test-store";
import { forgeline, tallyrail } from "../corpus/orgs";
import type { Org } from "../corpus/types";
import { type EvalEvent, evalEvents } from "./corpus-view";

const ORGS: ReadonlyMap<string, Org> = new Map([
  [tallyrail.id, tallyrail],
  [forgeline.id, forgeline],
]);

const PAGE = 100;

export const orgKey = (org: string) => `org_eval_${org}`;

const sourceOf = (event: EvalEvent) => `src_eval_${event.event.source}`;

const itemOf = ({ event }: EvalEvent) => ({
  refTier: "verified" as const,
  basis: event.source,
  event: {
    type: event.type,
    subject: event.subject,
    title: event.title,
    occurredAt: event.at,
    refs: event.refs.map(({ to, rel }) => ({ to, rel })),
    ...(event.actor ? { actor: event.actor } : {}),
    ...(event.text ? { text: event.text } : {}),
    ...(event.url ? { url: event.url } : {}),
    ...(event.data ? { data: event.data } : {}),
  },
});

const runsOf = (events: readonly EvalEvent[]) => {
  const runs: EvalEvent[][] = [];
  for (const event of events) {
    const last = runs.at(-1);
    if (
      last &&
      last.length < PAGE &&
      sourceOf(last[0] as EvalEvent) === sourceOf(event)
    ) {
      last.push(event);
    } else {
      runs.push([event]);
    }
  }
  return runs;
};

export const ingest = (org: string) =>
  Effect.gen(function* () {
    const key = orgKey(org);
    const events = evalEvents.filter((event) => event.org === org);
    for (const source of new Set(events.map(sourceOf))) {
      yield* seedSource(key, source, source.replace("src_eval_", ""));
    }
    yield* Effect.forEach(
      runsOf(events),
      (run) =>
        append(key, {
          sourceId: sourceOf(run[0] as EvalEvent),
          mode: "live",
          items: run.map(itemOf),
        }),
      { discard: true }
    );
    return events.length;
  });

const personOf = (person: { readonly id: string }) =>
  PersonId.make(`per_${person.id}`);

const actorsOf = (org: Org) =>
  org.people.flatMap((person) =>
    [
      `slack:user:${org.slackTeamId}:${person.slackUserId}`,
      `github:user:${person.githubLogin}`,
      `linear:user:${person.linearUserId}`,
    ].map((actor) => ({ actor, person: personOf(person) }))
  );

const orgNamed = (org: string) => {
  const found = ORGS.get(org);
  if (!found) {
    throw new Error(`unknown org ${org}`);
  }
  return found;
};

export const linkPeople = (org: string) =>
  atNextSeq(orgKey(org), (seq) =>
    actorsOf(orgNamed(org)).map(
      ({ actor, person }) =>
        sql`insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq) values (${orgKey(org)}, ${actor}, ${person}, 'confirmed', 1, true, ${seq})`
    )
  );

const membersOf = (orgId: string): Member[] => {
  const org = [...ORGS.values()].find((found) => orgKey(found.id) === orgId);
  return (org?.people ?? []).map((person) => ({
    personId: personOf(person),
    name: person.name,
    email: `${person.id}@${org?.id}.test`,
    role: "member" as const,
  }));
};

export const directoryLayer = (people: "linked" | "unlinked") =>
  Layer.succeed(
    Directory,
    Directory.of({
      role: () => Effect.succeedNone,
      members: (orgId) =>
        Effect.succeed({
          items: people === "linked" ? membersOf(orgId) : [],
        }),
      settings: () => Effect.die("unused"),
      apps: () => Effect.die("unused"),
    })
  );
