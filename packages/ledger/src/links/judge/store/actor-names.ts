import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { Directory } from "../../../api/directory";
import type { OrganizationId } from "../../../schema/ids";
import type { LedgerReader } from "../../../store/ledger-db";
import { select } from "../../../store/store-call";
import type { ActorNames, NameOf, PersonOf } from "../work-doc";

const IdentityRow = Schema.Struct({
  actor: Schema.String,
  person_id: Schema.String,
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
          sql`select actor, person_id from ledger.identities
            where org_id = ${orgId} and applied and until_seq is null`
        ),
        directory.members(orgId as OrganizationId),
      ],
      { concurrency: 2 }
    );
    const person = new Map(identities.map((row) => [row.actor, row.person_id]));
    const personOf: PersonOf = (actor) => person.get(actor) ?? actor;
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
    return { nameOf, personOf } satisfies ActorNames;
  });
