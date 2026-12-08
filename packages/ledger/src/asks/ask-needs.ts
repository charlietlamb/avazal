import { ASKS_THRESHOLD } from "@avazal/asks/ask-questions";
import { Option } from "effect";
import type { AskPlan, Verdict } from "./ask-plan";
import type { AskCue } from "./cues/ask-cue";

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

const ASK_QUESTIONS = ["asksAction", "requestsWork"];
const RATING_QUESTIONS = ["important", "aboutCode"];
const RATED_BY = "important";
const SETTLED = new Set(["done", "skipped", "failed"]);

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
  labels: EventLabels
): Option.Option<JobSpec> => {
  const resolve = Option.filter(plan.resolve, ({ ask, questions }) =>
    questions.some((question) => labels.get(question)?.subjectAskId !== ask.id)
  );
  const rate = plan.targeted && !labels.has(RATED_BY);
  if (!(plan.asksJudged || rate) && Option.isNone(resolve)) {
    return Option.none();
  }
  const subject = Option.getOrUndefined(resolve);
  return Option.some({
    eventId,
    questions: [
      ...(plan.asksJudged ? ASK_QUESTIONS : []),
      ...(rate ? RATING_QUESTIONS : []),
      ...(subject?.questions ?? []),
    ],
    subjectAskId: subject?.ask.id ?? null,
    subjectEventId: subject?.ask.lastEventId ?? null,
  });
};

export const sameSpec = (job: StoredJob, spec: JobSpec) =>
  job.questions?.join() === spec.questions.join() &&
  job.subjectAskId === spec.subjectAskId;

export const settled = (job: StoredJob) => SETTLED.has(job.state);
