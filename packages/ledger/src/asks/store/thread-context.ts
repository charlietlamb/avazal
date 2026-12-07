import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { threadRows } from "../../links/jobs/store/job-repository";
import { resolveRoots } from "../../links/jobs/thread-roots";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { visible, wholeOrg } from "../../store/visible";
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
    await threadRows(tx, orgId, subjects, cap)
  );
  return (subject: string) => rootOf.get(subject) ?? subject;
};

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
