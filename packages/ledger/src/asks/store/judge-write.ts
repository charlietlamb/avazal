import { ASKS_THRESHOLD } from "@avazal/asks/ask-questions";
import { sql } from "drizzle-orm";
import { Option, Schema } from "effect";
import { askLabels } from "../../db/tables/ask-labels";
import { appendLinksTx } from "../../links/store/link-repository";
import { LinkAssertion } from "../../schema/link";
import type { LedgerTx } from "../../store/ledger-db";
import { SLACK_CHANNEL_REPLY } from "../../store/visible";
import { lazySeq } from "../../work/store/tx-rows";
import { ASK_POLICY, GMAIL_ASK_POLICY, type Label } from "../judge/judge-call";
import { type AskJob, lockAskJob, settleAskJob } from "./ask-jobs-repository";
import type { Judging } from "./judge-context";

interface Judged {
  readonly labels: readonly Label[];
  readonly model: string;
}

export interface JudgeWrite {
  readonly found: Option.Option<Judged>;
  readonly job: AskJob;
  readonly judging: Judging;
  readonly token: string;
}

const decodeLink = Schema.decodeUnknownSync(LinkAssertion);

const linkChannelAnswer = (
  tx: LedgerTx,
  orgId: string,
  reply: string,
  ask: string,
  confidence: number
) =>
  appendLinksTx(tx, orgId, [
    decodeLink({
      from: reply,
      to: ask,
      rel: "replies_to",
      op: "assert",
      tier: "auto",
      confidence,
      method: SLACK_CHANNEL_REPLY,
      linkerVersion: ASK_POLICY,
      evidence: [{ eventId: reply }, { eventId: ask }],
    }),
  ]);

const answeredAsk = ({ channel }: Judging, labels: readonly Label[]) =>
  Option.firstSomeOf(
    labels.map((label) =>
      Option.fromNullable(
        label.question === "answers" && label.p >= ASKS_THRESHOLD
          ? channel.find(({ ask }) => ask.id === label.subjectAskId)
          : undefined
      ).pipe(Option.map(({ ask }) => ({ to: ask.lastEventId, p: label.p })))
    )
  );

export const judgeWrite =
  ({ job, token, judging, found }: JudgeWrite) =>
  async (tx: LedgerTx) => {
    if (!(await lockAskJob(tx, job, token))) {
      return { seq: 0, result: false };
    }
    const seq = await lazySeq(tx).next();
    const { labels, model } = Option.getOrElse(found, () => ({
      labels: [],
      model: "",
    }));
    if (labels.length > 0) {
      await tx
        .insert(askLabels)
        .values(
          labels.map((label) => ({
            ...label,
            model,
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
    const linked = await Option.match(answeredAsk(judging, labels), {
      onNone: () => Promise.resolve(0),
      onSome: ({ to, p }) =>
        linkChannelAnswer(tx, job.orgId, job.eventId, to, p).then(
          ({ seq: at }) => at
        ),
    });
    return { seq: Math.max(seq, linked), result: true };
  };
