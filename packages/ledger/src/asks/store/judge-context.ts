import { Effect, Option } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import type { AskJob } from "./ask-jobs-repository";
import { cueRowsById, type OpenedCue, openCues } from "./cue-events";

export interface Judging {
  readonly askText: Option.Option<string>;
  readonly cue: OpenedCue;
}

export const judging = (db: LedgerDb, job: AskJob) =>
  Effect.gen(function* () {
    const ids = [
      job.eventId,
      ...(job.subjectEventId ? [job.subjectEventId] : []),
    ];
    const cues = yield* openCues(
      job.orgId,
      yield* cueRowsById(db, job.orgId, ids)
    );
    const textOf = (id: string | null) =>
      Option.fromNullable(
        cues.find(({ event }) => event.id === id)?.event.text
      );
    return Option.map(
      Option.fromNullable(cues.find(({ event }) => event.id === job.eventId)),
      (cue): Judging => ({ cue, askText: textOf(job.subjectEventId) })
    );
  });
