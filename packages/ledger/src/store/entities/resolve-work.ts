import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { waitingRows } from "../../inbox/store/waiting-repository";
import { SubjectRef } from "../../schema/entity-ref";
import { WorkId } from "../../schema/ids";
import { WorkMember, WorkState } from "../../schema/work";
import type { LedgerReader } from "../ledger-db";
import { visible } from "../visible";
import { headlineOf } from "../work-headline";
import { visibleWorkMember } from "../work-populated";
import {
  findWork,
  findWorkById,
  type WorkScope,
  workMembers,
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
const decodeDetail = (detail: unknown) =>
  Schema.decodeUnknown(
    Schema.Struct({ state: WorkState, members: Schema.Array(WorkMember) })
  )(detail).pipe(Effect.orDie);
const isSubject = Schema.is(SubjectRef.fields.id);

const trustedMemberOf = (scope: WorkScope, workId: WorkId, subject: SQL) =>
  sql`exists (select 1 from ledger.work_members m
    where m.org_id = ${scope.orgId} and m.work_id = ${workId} and m.subject = ${subject}
      and m.kind <> 'auto' and ${visibleWorkMember(scope)})`;

const workEndpoint = (scope: WorkScope, workId: WorkId, ref: SQL) =>
  sql`${trustedMemberOf(scope, workId, ref)} or exists (select 1 from ledger.events e
    where e.id = ${ref} and ${visible(scope.orgId, scope.asOfSeq)} and ${trustedMemberOf(scope, workId, sql`e.subject`)})`;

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
        ? trustedMemberOf(scope, ref.id, sql`e.subject`)
        : sql`e.subject = ${anchor}`,
      RELATED_LIMIT + 1
    );
    const latest = yield* requireFound(Option.fromNullable(events[0]));
    const target =
      mergedInto === undefined
        ? Option.none()
        : yield* findWork(db, scope, mergedInto);
    const { key, title, board } = yield* headlineOf(orgId, work);
    const members = yield* workMembers(db, scope, ref.id);
    const roots = [...new Set(members.map(({ subject }) => subject))];
    const detail = yield* decodeDetail({ state: work.state, members });
    const waiting = yield* waitingRows(db, scope, roots);
    return {
      entity: {
        ...displayOf(orgId, ref, title || latest.title),
        key,
        board,
        state: detail.state,
        ...(anchor === undefined ? {} : { anchor: subjectRef(anchor) }),
        ...(Option.isSome(target) && isWorkId(target.value.id)
          ? { mergedInto: target.value.id }
          : {}),
        members: detail.members,
        waiting,
      },
      receipts: events,
      edgeFilter:
        mergedInto !== undefined && anchor !== undefined
          ? subjectLinks(scope, anchor)
          : sql`${workEndpoint(scope, ref.id, sql`g.from_ref`)} or ${workEndpoint(scope, ref.id, sql`g.to_ref`)}`,
    };
  });
