import { Effect } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { storeCall } from "../../../store/store-call";
import { ThreadTooLarge } from "../link-jobs";
import { threadEnds } from "../thread-roots";
import { siblingRoots, upsertJobs, walkThreads } from "./job-repository";

export interface Mark {
  readonly dueAt: Date;
  readonly linkerVersion: string;
  readonly orgId: string;
  readonly subjects: readonly string[];
}

export const markDirty = (db: LedgerDb, mark: Mark, maxWalk: number) =>
  Effect.gen(function* () {
    const walked = yield* storeCall(() =>
      walkThreads(db, mark.orgId, mark.subjects, maxWalk + 1)
    );
    if (walked.length > maxWalk) {
      return yield* new ThreadTooLarge({
        max: maxWalk,
        hint: "Mark fewer subjects at once; no job was written",
      });
    }
    const ends = threadEnds(mark.subjects, walked);
    const danglings = [
      ...new Set(
        ends.flatMap((end) => (end._tag === "dangling" ? [end.to] : []))
      ),
    ];
    const siblings =
      danglings.length === 0
        ? new Map<string, string>()
        : new Map(
            (yield* storeCall(() =>
              siblingRoots(db, mark.orgId, danglings)
            )).map(({ dangling, root }) => [dangling, root])
          );
    const roots = [
      ...new Set(
        ends.map((end) =>
          end._tag === "root" ? end.root : (siblings.get(end.to) ?? end.top)
        )
      ),
    ];
    if (roots.length > 0) {
      yield* storeCall(() =>
        upsertJobs(db, mark.orgId, mark.linkerVersion, roots, mark.dueAt)
      );
    }
  });
