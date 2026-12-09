import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { waitingRows } from "../../inbox/store/waiting-repository";
import { SubjectRef } from "../../schema/entity-ref";
import { WorkId } from "../../schema/ids";
import { WorkMember, WorkState } from "../../schema/work";
import type { LedgerReader } from "../ledger-db";
import { probe } from "../visible";
import { currentHeadlineOf } from "../work-headline";
import { visibleWorkMember } from "../work-populated";
import {
  findWork,
  findWorkById,
  type WorkScope,
  workMembers,
} from "../work-repository";
import { subjectRefs } from "./edge-repository";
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

const trustedSubjects = (scope: WorkScope, workId: WorkId): SQL =>
  sql`select m.subject from ledger.work_members m
    where m.org_id = ${scope.orgId} and m.work_id = ${workId} and m.kind <> 'auto' and ${visibleWorkMember(scope)}`;

const workRefs = (scope: WorkScope, workId: WorkId): SQL =>
  sql`select s.subject as ref from (${trustedSubjects(scope, workId)}) s
    union select e.id from ledger.events e
    where e.org_id = ${scope.orgId} and e.subject in (${trustedSubjects(scope, workId)}) and ${probe.visible(scope, scope.asOfSeq)}`;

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
    const { key, title, board } = yield* currentHeadlineOf(db, scope, work);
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
      edgeRefs:
        mergedInto !== undefined && anchor !== undefined
          ? subjectRefs(scope, anchor)
          : workRefs(scope, ref.id),
    };
  });
