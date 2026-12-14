import { ASKS_THRESHOLD } from "@avazal/asks/ask-questions";
import { Option } from "effect";
import type { AskPlan, Verdict } from "./ask-plan";
import type { AskCue } from "./cues/ask-cue";
import { CHANNEL_ANSWER } from "./judge/channel-answer";

export interface StoredLabel {
  readonly p: number;
  readonly subjectAskId: string | null;
}

export type EventLabels = ReadonlyMap<string, StoredLabel>;

export interface JobSpec {
  readonly eventId: string;
  readonly questions: readonly string[];
  readonly subjectAskId: string | null;
  readonly subjectEventId: string | null;
}

export interface StoredJob {
  readonly questions: readonly string[] | null;
  readonly state: string;
  readonly subjectAskId: string | null;
}

const ASK_QUESTIONS = ["asksAction", "requestsWork", "blocking"];
const RATING_QUESTIONS = ["important", "aboutCode"];
const RATED_BY = "important";
const SETTLED = new Set(["done", "skipped"]);

export const labelledVerdict =
  (labels: EventLabels, missing: (cue: AskCue) => boolean | "judge"): Verdict =>
  (cue) => {
    if (cue.judge._tag === "none") {
      return true;
    }
    const label = labels.get(cue.judge.question);
    return label === undefined ? missing(cue) : label.p >= ASKS_THRESHOLD;
  };

export const specOf = (
  eventId: string,
  plan: AskPlan,
  labels: EventLabels,
  channel: boolean
): Option.Option<JobSpec> => {
  const subject = plan.resolve.find(({ ask, questions }) =>
    questions.some((question) => labels.get(question)?.subjectAskId !== ask.id)
  );
  const rate = plan.targeted && !labels.has(RATED_BY);
  if (!(plan.asksJudged || rate || channel) && subject === undefined) {
    return Option.none();
  }
  return Option.some({
    eventId,
    questions: [
      ...(plan.asksJudged ? ASK_QUESTIONS : []),
      ...(rate ? RATING_QUESTIONS : []),
      ...(subject?.questions ?? []),
      ...(channel ? [CHANNEL_ANSWER] : []),
    ],
    subjectAskId: subject?.ask.id ?? null,
    subjectEventId: subject?.subjectEventId ?? null,
  });
};

export const sameSpec = (job: StoredJob, spec: JobSpec) =>
  spec.questions.every((question) => job.questions?.includes(question)) &&
  job.subjectAskId === spec.subjectAskId;

export const settled = (job: StoredJob) => SETTLED.has(job.state);
