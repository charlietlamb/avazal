import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { threadRows } from "../../links/jobs/store/job-repository";
import { resolveRoots } from "../../links/jobs/thread-roots";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { liveAt, nativeReply, visible, wholeOrg } from "../../store/visible";
import { txRows } from "../../work/store/tx-rows";
import { THREAD_TYPES } from "../cues/ask-cues";

const LATEST = Number.MAX_SAFE_INTEGER;

const Author = Schema.Struct({ subject: Schema.String, actor: Schema.String });

export const rootsOf = async (
  tx: LedgerTx,
  orgId: string,
  subjects: readonly string[],
  cap: number
) => {
  const { rootOf } = resolveRoots(
    subjects,
    await threadRows(tx, orgId, subjects, cap, true)
  );
  return (subject: string) => rootOf.get(subject) ?? subject;
};

const Speaker = Schema.Struct({ id: Schema.String, actor: Schema.String });

export interface Reply {
  readonly actor: string;
  readonly at: Date;
  readonly id: string;
  readonly root: string;
}

export const lastSpeakers = async (
  tx: LedgerTx,
  orgId: string,
  replies: readonly Reply[]
) =>
  new Map(
    (
      await txRows(
        tx,
        Speaker,
        sql`select t.id, p.actor
          from unnest(${textArray(replies.map(({ id }) => id))}, ${textArray(replies.map(({ root }) => root))},
            ${textArray(replies.map(({ actor }) => actor))}, ${textArray(replies.map(({ at }) => at.toISOString()))})
            as t(id, root, actor, at)
          cross join lateral (
            select e.actor from ledger.events e
            where (e.subject = t.root or e.id in (
                select r.from_ref from ledger.edges r
                where r.org_id = ${orgId} and r.rel = 'replies_to' and r.to_ref = t.root and ${nativeReply("r")} and ${liveAt("r", LATEST)}))
              and e.type = any(${textArray(THREAD_TYPES)}) and e.actor is not null and e.actor <> t.actor
              and e.occurred_at < t.at::timestamptz and ${visible(wholeOrg(orgId), LATEST)}
            order by e.occurred_at desc, e.seq desc limit 1) p`
      )
    ).map(({ id, actor }) => [id, actor])
  );

export const rootAuthors = async (
  tx: LedgerTx,
  orgId: string,
  roots: readonly string[]
) =>
  new Map(
    (
      await txRows(
        tx,
        Author,
        sql`select distinct on (e.subject) e.subject, e.actor from ledger.events e
          where e.subject = any(${textArray(roots)}) and e.type = any(${textArray(THREAD_TYPES)}) and e.actor is not null and ${visible(wholeOrg(orgId), LATEST)}
          order by e.subject, e.occurred_at, e.seq`
      )
    ).map(({ subject, actor }) => [subject, actor])
  );
