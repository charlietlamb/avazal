import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { SubjectRef } from "../../schema/entity-ref";
import { WorkId } from "../../schema/ids";
import type { LedgerReader } from "../ledger-db";
import { visible } from "../visible";
import {
  findWork,
  findWorkById,
  visibleWorkMember,
  type WorkScope,
} from "../work-repository";
import { subjectLinks } from "./edge-repository";
import {
  displayOf,
  missing,
  RELATED_LIMIT,
  requireFound,
  subjectRef,
} from "./entity-shape";
import { receipts } from "./receipt-repository";

const isWorkId = Schema.is(WorkId);
const isSubject = Schema.is(SubjectRef.fields.id);

const memberOf = (
  scope: WorkScope,
  workId: WorkId,
  subject: SQL,
  membership: SQL = sql`true`
) =>
  sql`exists (select 1 from ledger.work_members m
    where m.org_id = ${scope.orgId} and m.work_id = ${workId} and m.subject = ${subject}
      and ${membership} and ${visibleWorkMember(scope)})`;

const workEndpoint = (scope: WorkScope, workId: WorkId, ref: SQL) =>
  sql`${memberOf(scope, workId, ref)} or exists (select 1 from ledger.events e
    where e.id = ${ref} and ${visible(scope.orgId, scope.asOfSeq)} and ${memberOf(scope, workId, sql`e.subject`)})`;

export const resolveWork = (
  db: LedgerReader,
  scope: WorkScope,
  ref: { kind: "work"; id: WorkId }
) =>
  Effect.gen(function* () {
    const { orgId } = scope;
    const work = yield* Effect.flatMap(
      findWorkById(db, scope, ref.id),
      requireFound
    );
    const anchor = isSubject(work.anchor) ? work.anchor : undefined;
    const mergedInto = isWorkId(work.merged_into)
      ? work.merged_into
      : undefined;
    if (mergedInto !== undefined && anchor === undefined) {
      return yield* missing;
    }
    const events = yield* receipts(
      db,
      scope,
      mergedInto === undefined
        ? memberOf(scope, ref.id, sql`e.subject`, sql`m.kind <> 'auto'`)
        : sql`e.subject = ${anchor}`,
      RELATED_LIMIT + 1
    );
    const latest = yield* requireFound(Option.fromNullable(events[0]));
    const target =
      mergedInto === undefined
        ? Option.none()
        : yield* findWork(db, scope, mergedInto);
    return {
      entity: {
        ...displayOf(orgId, ref, latest.title),
        ...(anchor === undefined ? {} : { anchor: subjectRef(anchor) }),
        ...(Option.isSome(target) && isWorkId(target.value.id)
          ? { mergedInto: target.value.id }
          : {}),
      },
      receipts: events,
      edgeFilter:
        mergedInto !== undefined && anchor !== undefined
          ? subjectLinks(scope, anchor)
          : sql`${workEndpoint(scope, ref.id, sql`g.from_ref`)} or ${workEndpoint(scope, ref.id, sql`g.to_ref`)}`,
    };
  });
