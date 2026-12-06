import { Option } from "effect";
import { askLabels } from "../../db/tables/ask-labels";
import type { LedgerTx } from "../../store/ledger-db";
import { lazySeq } from "../../work/store/tx-rows";
import { type Answers, ASK_POLICY, labelsOf } from "../judge/judge-call";
import { type AskJob, lockAskJob, settleAskJob } from "./ask-jobs-repository";
import type { Judging } from "./judge-context";

interface Judged {
  readonly answers: Answers;
  readonly model: string;
}

export interface JudgeWrite {
  readonly found: Option.Option<Judged>;
  readonly job: AskJob;
  readonly judging: Judging;
  readonly token: string;
}

export const judgeWrite =
  ({ job, token, judging, found }: JudgeWrite) =>
  async (tx: LedgerTx) => {
    if (!(await lockAskJob(tx, job, token))) {
      return { seq: 0, result: false };
    }
    const seq = await lazySeq(tx).next();
    const labels = Option.match(found, {
      onNone: () => [],
      onSome: ({ answers, model }) =>
        labelsOf(answers, job.subjectAskId).map((label) => ({
          ...label,
          model,
        })),
    });
    if (labels.length > 0) {
      await tx
        .insert(askLabels)
        .values(
          labels.map((label) => ({
            ...label,
            orgId: job.orgId,
            eventId: job.eventId,
            versionHash: judging.cue.versionHash,
            policyVersion: ASK_POLICY,
            seq,
          }))
        )
        .onConflictDoNothing();
    }
    await settleAskJob(
      tx,
      job,
      token,
      Option.isNone(found) ? "safeguard" : null
    );
    return { seq, result: true };
  };
