import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { atNextSeq } from "./test-store";

export const workId = (letter: string) => `wrk_${letter.repeat(26)}`;

export const openWork = (
  org: string,
  id: string,
  subjects: readonly string[]
) =>
  Effect.gen(function* () {
    yield* atNextSeq(org, (seq) => [
      sql`insert into ledger.work_items (org_id, id, state, anchor, opened_at, last_at, seq) values (${org}, ${id}, 'open', ${subjects[0] ?? ""}, now(), now(), ${seq})`,
    ]);
    for (const subject of subjects) {
      yield* moveMember(org, subject, id);
    }
  });

export const moveMember = (org: string, subject: string, id: string) =>
  atNextSeq(org, (seq) => [
    sql`update ledger.work_members set until_seq = ${seq} where org_id = ${org} and subject = ${subject} and kind = 'part_of' and until_seq is null`,
    sql`insert into ledger.work_members (org_id, subject, work_id, kind, seq) values (${org}, ${subject}, ${id}, 'part_of', ${seq})`,
  ]);

export const assignActor = (org: string, actor: string, person: string) =>
  atNextSeq(org, (seq) => [
    sql`update ledger.identities set until_seq = ${seq} where org_id = ${org} and actor = ${actor} and until_seq is null`,
    sql`insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq) values (${org}, ${actor}, ${person}, 'confirmed', 1, true, ${seq})`,
  ]);
