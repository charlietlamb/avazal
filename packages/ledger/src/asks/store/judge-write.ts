import { Option } from "effect";
import { askLabels } from "../../db/tables/ask-labels";
import type { LedgerTx } from "../../store/ledger-db";
import { lazySeq } from "../../work/store/tx-rows";
import type { AskPlan } from "../ask-plan";
import {
  type Answers,
  ASK_POLICY,
  judgedVerdict,
  labelsOf,
} from "../judge/judge-call";
import { type AskJob, lockAskJob, settleAskJob } from "./ask-jobs-repository";
import { dropAsks, writeAsks } from "./asks-repository";
import { type Judging, planIn } from "./judge-context";

interface Judged {
  readonly answers: Answers;
  readonly model: string;
}

export interface JudgeWrite {
  readonly found: Option.Option<Judged>;
  readonly job: AskJob;
  readonly judging: Judging;
  readonly plan: AskPlan;
  readonly token: string;
}

export const judgeWrite =
  ({ job, token, judging, plan, found }: JudgeWrite) =>
  async (tx: LedgerTx) => {
    if (!(await lockAskJob(tx, job, token))) {
      return { seq: 0, result: false };
    }
    const verdict = judgedVerdict(Option.map(found, ({ answers }) => answers));
    const { writes } = await planIn(tx, job.orgId, judging, verdict);
    const labels = Option.match(found, {
      onNone: () => [],
      onSome: ({ answers, model }) =>
        labelsOf(plan, answers).map((label) => ({ ...label, model })),
    });
    const dropped = plan.standing
      .filter(({ cue }) => !verdict(cue))
      .map(({ ask }) => ask.id);
    const seq =
      writes.length + labels.length + dropped.length > 0
        ? await lazySeq(tx).next()
        : 0;
    if (writes.length > 0) {
      await writeAsks(tx, job.orgId, seq, writes);
    }
    await dropAsks(tx, job.orgId, seq, job.eventId, dropped);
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
