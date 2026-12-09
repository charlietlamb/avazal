import { ASKS_THRESHOLD } from "@avazal/asks/ask-questions";
import { sql } from "drizzle-orm";
import { Option } from "effect";
import { askLabels } from "../../db/tables/ask-labels";
import type { LedgerTx } from "../../store/ledger-db";
import { lazySeq, type Run } from "../../work/store/tx-rows";
import {
  type Answers,
  ASK_POLICY,
  GMAIL_ASK_POLICY,
  labelsOf,
} from "../judge/judge-call";
import { type AskJob, lockAskJob, settleAskJob } from "./ask-jobs-repository";
import type { Judging } from "./judge-context";
import { linkChannelAnswer } from "./slack-channel-answers";

interface Judged {
  readonly answers: Answers;
  readonly model: string;
}

export interface JudgeWrite {
  readonly found: Option.Option<Judged>;
  readonly job: AskJob;
  readonly judging: Judging;
  readonly run: Run;
  readonly token: string;
}

export const judgeWrite =
  ({ job, token, judging, found, run }: JudgeWrite) =>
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
            policyVersion:
              label.question === "asksAction" &&
              judging.recipientEngaged !== undefined
                ? GMAIL_ASK_POLICY
                : ASK_POLICY,
            seq,
          }))
        )
        .onConflictDoUpdate({
          target: [
            askLabels.orgId,
            askLabels.eventId,
            askLabels.question,
            askLabels.versionHash,
          ],
          set: {
            p: sql`excluded.p`,
            subjectAskId: sql`excluded.subject_ask_id`,
            model: sql`excluded.model`,
            policyVersion: sql`excluded.policy_version`,
            seq: sql`excluded.seq`,
          },
        });
    }
    await settleAskJob(
      tx,
      job,
      token,
      Option.isNone(found) ? "safeguard" : null
    );
    const confidence = labels.find(({ question }) => question === "answers")?.p;
    const linked =
      judging.channelReply &&
      confidence !== undefined &&
      confidence >= ASKS_THRESHOLD &&
      job.subjectEventId !== null
        ? await linkChannelAnswer(
            tx,
            run,
            job.orgId,
            job.eventId,
            job.subjectEventId,
            confidence
          )
        : 0;
    return { seq: Math.max(seq, linked), result: true };
  };
