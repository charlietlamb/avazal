import { Effect, Option } from "effect";
import type { LedgerDb, LedgerTx } from "../../store/ledger-db";
import { storeCall } from "../../store/store-call";
import { type AskPlan, planAsks, type Verdict } from "../ask-plan";
import type { AskJob } from "./ask-jobs-repository";
import { openAsks } from "./asks-repository";
import { cueRowsById, type OpenedCue, openCues } from "./cue-events";
import { rootAuthors, rootsOf } from "./thread-context";

export interface Judging {
  readonly cue: OpenedCue;
  readonly root: string;
  readonly rootAuthor: Option.Option<string>;
}

const opened = (db: LedgerDb, orgId: string, id: string) =>
  Effect.flatMap(cueRowsById(db, orgId, [id]), (rows) =>
    Effect.map(openCues(orgId, rows), (cues) => Option.fromNullable(cues[0]))
  );

export const planIn = async (
  tx: LedgerTx,
  orgId: string,
  { cue, root, rootAuthor }: Judging,
  verdict: Verdict
) =>
  planAsks({
    orgId,
    event: cue.event,
    root,
    rootAuthor,
    open: await openAsks(tx, orgId, [root]),
    verdict,
  });

export const judging = (db: LedgerDb, job: AskJob, threadCap: number) =>
  Effect.flatMap(opened(db, job.orgId, job.eventId), (found) =>
    Option.match(found, {
      onNone: () => Effect.succeedNone,
      onSome: (cue) =>
        storeCall(() =>
          db.transaction(async (tx) => {
            const subject = cue.event.subject;
            const root = (await rootsOf(tx, job.orgId, [subject], threadCap))(
              subject
            );
            const authors = await rootAuthors(tx, job.orgId, [root]);
            return Option.some({
              cue,
              root,
              rootAuthor: Option.fromNullable(authors.get(root)),
            });
          })
        ),
    })
  );

export const askTextOf = (db: LedgerDb, orgId: string, plan: AskPlan) =>
  Option.match(plan.resolve, {
    onNone: () => Effect.succeedNone,
    onSome: ({ ask }) =>
      Effect.map(opened(db, orgId, ask.lastEventId), (found) =>
        Option.flatMap(found, ({ event }) => Option.fromNullable(event.text))
      ),
  });
