import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { Directory } from "../../../api/directory";
import type { OrganizationId } from "../../../schema/ids";
import type { LedgerReader } from "../../../store/ledger-db";
import { select } from "../../../store/store-call";
import type { NameOf, PersonOf } from "../work-doc";

const IdentityRow = Schema.Struct({
  actor: Schema.String,
  person_id: Schema.String,
});

const GITHUB = /^github:(?:user|bot):(.+)$/u;

export interface ActorNames {
  readonly nameOf: NameOf;
  readonly personOf: PersonOf;
}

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
    const memberName = new Map(
      members.items.map((member) => [member.personId as string, member.name])
    );
    const personOf: PersonOf = (actor) => person.get(actor) ?? actor;
    const nameOf: NameOf = (actor) => {
      if (actor === undefined) {
        return;
      }
      return (
        memberName.get(personOf(actor)) ??
        stated.get(actor) ??
        GITHUB.exec(actor)?.[1]
      );
    };
    return { nameOf, personOf } satisfies ActorNames;
  });
