import type { LedgerTx } from "../../store/ledger-db";
import { lazySeq } from "../../work/store/tx-rows";
import { planBatch } from "../ask-batch";
import { ASK_WINDOW_MS } from "../ask-window";
import type { CueEvent } from "../cues/addressees";
import { askedSeq, saveCursor } from "./ask-cursor-repository";
import { enqueueJobs } from "./ask-jobs-repository";
import { openAsks, writeAsks } from "./asks-repository";
import { rootAuthors, rootsOf } from "./thread-context";

export interface AskPassInput {
  readonly after: number;
  readonly events: readonly CueEvent[];
  readonly judge: boolean;
  readonly next: number;
  readonly now: Date;
  readonly orgId: string;
  readonly threadCap: number;
}

export const askPass =
  ({ orgId, events, after, next, now, judge, threadCap }: AskPassInput) =>
  async (tx: LedgerTx) => {
    const cursor = await askedSeq(tx, orgId, judge);
    if (cursor !== after) {
      return { seq: 0, result: cursor };
    }
    const subjects = [...new Set(events.map((event) => event.subject))];
    const rootOf = await rootsOf(tx, orgId, subjects, threadCap);
    const roots = [...new Set(subjects.map(rootOf))];
    const { writes, judged } = planBatch({
      orgId,
      events,
      rootOf,
      authors: await rootAuthors(tx, orgId, roots),
      open: await openAsks(tx, orgId, roots),
      judge,
      since: new Date(now.getTime() - ASK_WINDOW_MS),
    });
    const seq = writes.length > 0 ? await lazySeq(tx).next() : 0;
    if (writes.length > 0) {
      await writeAsks(tx, orgId, seq, writes);
    }
    await enqueueJobs(tx, orgId, judged, now);
    await saveCursor(tx, orgId, next, judge);
    return { seq, result: next };
  };
