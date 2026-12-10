import { makeJevMemory } from "@avazal/jev/jev-memory";
import type { JevAnswers } from "@avazal/jev/jev-reply";
import { sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { AskJudge } from "../../src/asks/ask-judge";
import { AskDeriverLive } from "../../src/asks/store/ask-deriver-live";
import { AskJudgeLive } from "../../src/asks/store/ask-judge-live";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import { LinkStoreLive } from "../../src/links/store/link-store-live";
import { EventStoreLive } from "../../src/store/event-store-live";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import { rows, withStore } from "../support/test-store";
import { deriveAsks, post } from "./ask-support";

let given: JevAnswers = () => ({});

export const jev = makeJevMemory((request) => ({
  important: 0.9,
  ...given(request),
}));

export const answerBy = (answering: JevAnswers) => {
  given = answering;
  jev.reset();
};

export const answerWith = (answers: Readonly<Record<string, number>>) =>
  answerBy(() => answers);

export const channelPicks = (choice: string) =>
  answerBy(() => ({ channelAnswer: { [choice]: 0.95 } }));

export const judgeAnswers = (yes: boolean) =>
  answerBy(() => ({
    answers: yes ? 0.95 : 0.05,
    channelAnswer: { [yes ? "answers1" : "none"]: 0.95 },
  }));

const SHIFT = Date.now() - Date.parse("2026-12-06T12:00:00Z");

const recent = (at: string) => new Date(Date.parse(at) + SHIFT).toISOString();

const JudgeOn = Layer.setConfigProvider(
  ConfigProvider.fromMap(new Map([["TYPESAFE_API_KEY", "jev-memory"]])).pipe(
    ConfigProvider.orElse(() => ConfigProvider.fromEnv())
  )
);

export const judgeStores = Layer.mergeAll(
  EventStoreLive,
  LinkStoreLive,
  AskDeriverLive.pipe(Layer.provide(JudgeOn)),
  AskJudgeLive.pipe(
    Layer.provide(Layer.mergeAll(jev.layer, JevMeterLive, IntakeLimitsLive))
  )
);

export const judgeLayer = withStore(judgeStores);

export const ROOT = "slack:C1/1.000";
export const MAYA = "slack:user:T1:UMAYA";
export const DAN = "slack:user:T1:UDAN";
export const INES = "slack:user:T1:UINES";

export const say = (
  org: string,
  actor: string,
  text: string,
  at: string,
  thread: {
    readonly mentions?: string[];
    readonly reply?: string;
    readonly subject?: string;
  } = {}
) =>
  post(org, {
    type: "slack.message.posted",
    subject:
      thread.reply === undefined ? (thread.subject ?? ROOT) : `slack:C1/${at}`,
    actor,
    at: recent(at),
    text,
    data: { teamId: "T1", mentions: thread.mentions ?? [] },
    ...(thread.reply === undefined ? {} : { replyTo: thread.reply }),
  });

export const judgeAll = (org: string) =>
  Effect.flatMap(AskJudge, (judge) =>
    Effect.zipRight(deriveAsks(org), judge.runOnce).pipe(
      Effect.repeat({ while: (claimed) => claimed > 0 })
    )
  ).pipe(Effect.orDie);

export interface LabelRow {
  readonly model: string;
  readonly p: number;
  readonly policy_version: string;
  readonly question: string;
  readonly subject_ask_id: string | null;
}

export const labelsOf = (org: string) =>
  rows<LabelRow>(
    sql`select question, round(p::numeric, 2)::float8 as p, subject_ask_id, model, policy_version
      from ledger.ask_labels where org_id = ${org} order by seq, question`
  );

export const jobsOf = (org: string) =>
  rows<{ reason: string | null; state: string }>(
    sql`select state, reason from ledger.ask_jobs where org_id = ${org} order by event_id`
  );
