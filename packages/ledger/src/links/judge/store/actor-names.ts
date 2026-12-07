import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { Directory } from "../../../api/directory";
import type { OrganizationId } from "../../../schema/ids";
import type { LedgerReader } from "../../../store/ledger-db";
import { select } from "../../../store/store-call";
import type { ActorNames, NameOf } from "../work-doc";

const IdentityRow = Schema.Struct({
  actor: Schema.String,
  person_id: Schema.String,
  applied: Schema.Boolean,
});

const GITHUB = /^github:(?:user|bot):(.+)$/u;
const BOT = /^(?:slack:bot|github:bot|linear:app):/u;
const LABELLED = /\bbot\b|\[bot\]/iu;

export const botLabel = (actor: string, name: string | undefined) => {
  if (!BOT.test(actor)) {
    return name;
  }
  if (name === undefined) {
    return "a bot";
  }
  return LABELLED.test(name) ? name : `${name} (bot)`;
};

export const actorPeople = (rows: readonly (typeof IdentityRow.Type)[]) => {
  const applied = new Map(
    rows.filter((row) => row.applied).map((row) => [row.actor, row.person_id])
  );
  const suggested = Map.groupBy(
    rows.filter((row) => !row.applied),
    (row) => row.actor
  );
  const personOf = (actor: string) => applied.get(actor) ?? actor;
  const peopleOf = (actor: string) => [
    ...new Set([
      personOf(actor),
      ...(suggested.get(actor) ?? []).map((row) => row.person_id),
    ]),
  ];
  return { personOf, peopleOf };
};

export const actorNames = (
  db: LedgerReader,
  directory: typeof Directory.Service,
  orgId: string,
  stated: ReadonlyMap<string, string>
) =>
  Effect.gen(function* () {
    const [identities, members] = yield* Effect.all(
      [
        select(
          db,
          IdentityRow,
          sql`select actor, person_id, applied from ledger.identities
            where org_id = ${orgId} and until_seq is null
              and (applied or tier = 'inferred')`
        ),
        directory.members(orgId as OrganizationId),
      ],
      { concurrency: 2 }
    );
    const { personOf, peopleOf } = actorPeople(identities);
    const memberName = new Map(
      members.items.map((member) => [member.personId as string, member.name])
    );
    const personName = new Map(
      [...stated].map(([actor, name]) => [personOf(actor), name])
    );
    const nameOf: NameOf = (actor) =>
      actor === undefined
        ? undefined
        : botLabel(
            actor,
            memberName.get(personOf(actor)) ??
              stated.get(actor) ??
              personName.get(personOf(actor)) ??
              GITHUB.exec(actor)?.[1]
          );
    return { nameOf, peopleOf } satisfies ActorNames;
  });
