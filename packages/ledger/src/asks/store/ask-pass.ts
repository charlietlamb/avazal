import { Option } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import { lazySeq, type Run } from "../../work/store/tx-rows";
import { planBatch, type SeqEvent } from "../ask-batch";
import { ASK_WINDOW_MS } from "../ask-window";
import { askedSeq, saveCursor } from "./ask-cursor-repository";
import { enqueueJobs, storedJobs } from "./ask-jobs-repository";
import { openAsks, writeAsks } from "./asks-repository";
import { adjacentSlackAsks } from "./slack-adjacency";
import { slackAnswerCandidates } from "./slack-channel-answers";
import { storedLabels } from "./stored-labels";
import { lastSpeakers, rootAuthors, rootsOf } from "./thread-context";

export interface Walk {
  readonly cursor: number;
  readonly held: ReadonlySet<string>;
  readonly holdAt: Option.Option<number>;
  readonly scan: number;
}

export interface AskPassInput {
  readonly events: readonly SeqEvent[];
  readonly judge: boolean;
  readonly next: number;
  readonly now: Date;
  readonly orgId: string;
  readonly run: Run;
  readonly threadCap: number;
  readonly walk: Walk;
}

export const askPass =
  ({ orgId, events, walk, next, now, judge, run, threadCap }: AskPassInput) =>
  async (
    tx: LedgerTx
  ): Promise<{ seq: number; result: Option.Option<Walk> }> => {
    if ((await askedSeq(tx, orgId, judge)) !== walk.cursor) {
      return { seq: 0, result: Option.none() };
    }
    const subjects = [...new Set(events.map(({ event }) => event.subject))];
    const ids = events.map(({ event }) => event.id);
    const rootOf = await rootsOf(tx, orgId, subjects, threadCap);
    const roots = [...new Set(subjects.map(rootOf))];
    const replies = events.flatMap(
      ({ event: { id, subject, actor, occurredAt } }) =>
        actor === undefined || rootOf(subject) === subject
          ? []
          : [{ id, actor, at: occurredAt, root: rootOf(subject) }]
    );
    const cues = events.map(({ event }) => event);
    const channelAnswers = judge
      ? await slackAnswerCandidates(tx, run, orgId, cues, walk.cursor)
      : [];
    const adjacency = judge
      ? await adjacentSlackAsks(tx, orgId, cues, rootOf)
      : new Map();
    const batch = planBatch({
      adjacency,
      channelAnswers: Map.groupBy(channelAnswers, ({ event }) => event),
      orgId,
      events,
      rootOf,
      held: walk.held,
      authors: await rootAuthors(tx, orgId, roots),
      speakers: await lastSpeakers(tx, orgId, replies),
      open: await openAsks(tx, orgId, [
        ...new Set([
          ...roots,
          ...channelAnswers.map(({ root }) => root),
          ...Array.from(adjacency.values(), ({ root }) => root),
        ]),
      ]),
      labels: judge ? await storedLabels(tx, orgId, ids) : new Map(),
      jobs: judge ? await storedJobs(tx, orgId, ids) : new Map(),
      judge,
      since: new Date(now.getTime() - ASK_WINDOW_MS),
    });
    const seq = batch.writes.length > 0 ? await lazySeq(tx).next() : 0;
    if (batch.writes.length > 0) {
      await writeAsks(tx, orgId, seq, batch.writes);
    }
    await enqueueJobs(tx, orgId, batch.enqueue, now);
    const holdAt = Option.orElse(walk.holdAt, () => batch.holdAt);
    const cursor = Option.getOrElse(holdAt, () => next);
    await saveCursor(tx, orgId, cursor, judge);
    return {
      seq,
      result: Option.some({ cursor, held: batch.held, holdAt, scan: next }),
    };
  };
