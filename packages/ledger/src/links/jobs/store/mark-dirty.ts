import { Array as Arr, Effect } from "effect";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { storeCall } from "../../../store/store-call";
import type { LinkJob } from "../link-job";
import { type Resolution, resolveRoots } from "../thread-roots";
import { lockedForMarks, threadRows, writeJobs } from "./job-repository";

export interface Mark {
  readonly dueAt: Date;
  readonly linkerVersion: string;
  readonly orgId: string;
  readonly subjects: readonly string[];
}

const merged = (left: Resolution, right: Resolution): Resolution => {
  const rootOf = new Map([...left.rootOf, ...right.rootOf]);
  const roots = new Set(rootOf.values());
  return {
    over: new Set([...left.over, ...right.over]),
    rootOf,
    stale: new Set(
      [...left.stale, ...right.stale].filter((stale) => !roots.has(stale))
    ),
  };
};

const resolve = async (
  tx: LedgerTx,
  orgId: string,
  subjects: readonly string[],
  cap: number
): Promise<Resolution> => {
  const rows = await threadRows(tx, orgId, subjects, cap);
  if (rows.length <= cap) {
    return resolveRoots(subjects, rows);
  }
  if (subjects.length === 1) {
    return { over: new Set(subjects), rootOf: new Map(), stale: new Set() };
  }
  const half = Math.ceil(subjects.length / 2);
  const left = await resolve(tx, orgId, subjects.slice(0, half), cap);
  return merged(left, await resolve(tx, orgId, subjects.slice(half), cap));
};

const settle = async (
  tx: LedgerTx,
  mark: Mark,
  cap: number,
  rootsOf: (resolution: Resolution) => readonly string[]
) => {
  const resolution = await resolve(
    tx,
    mark.orgId,
    [...new Set(mark.subjects)],
    cap
  );
  await writeJobs(tx, {
    ...mark,
    roots: [...new Set(rootsOf(resolution))],
    stale: [...resolution.stale],
    over: [...resolution.over],
  });
  return resolution;
};

export const markDirty = (db: LedgerDb, mark: Mark, cap: number) =>
  storeCall(() =>
    lockedForMarks(db, mark.orgId, (tx) =>
      settle(tx, mark, cap, (resolution) => [...resolution.rootOf.values()])
    )
  ).pipe(Effect.asVoid);

const moved = (resolution: Resolution, root: string) =>
  resolution.rootOf.get(root) !== root;

const canonicalOf = (
  db: LedgerDb,
  jobs: Arr.NonEmptyReadonlyArray<LinkJob>,
  dueAt: Date,
  cap: number
) => {
  const { orgId, linkerVersion } = Arr.headNonEmpty(jobs);
  const subjects = jobs.map((job) => job.root);
  return lockedForMarks(db, orgId, async (tx) => {
    const resolution = await settle(
      tx,
      { orgId, linkerVersion, subjects, dueAt },
      cap,
      (found) =>
        subjects
          .filter((root) => moved(found, root))
          .flatMap((root) => found.rootOf.get(root) ?? [])
          .filter((root) => !subjects.includes(root))
    );
    return jobs.filter((job) => !moved(resolution, job.root));
  });
};

export const keepCanonical = (
  db: LedgerDb,
  jobs: readonly LinkJob[],
  dueAt: Date,
  cap: number
) =>
  Effect.forEach(
    Object.values(
      Arr.groupBy(jobs, (job) => JSON.stringify([job.orgId, job.linkerVersion]))
    ),
    (group) => storeCall(() => canonicalOf(db, group, dueAt, cap))
  ).pipe(Effect.map(Arr.flatten));
