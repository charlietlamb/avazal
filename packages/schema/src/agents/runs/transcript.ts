import type {
  MessageVia,
  PullRequestState,
  QuestionOption,
  RunState,
  StepKind,
  StepOutcome,
} from "./events";
import type { Delivery } from "./harness";
import type { RunImage } from "./image";

export interface Step {
  readonly detail: string | null;
  readonly id: string;
  readonly kind: StepKind;
  readonly outcome: StepOutcome | "running";
  readonly output: string;
  readonly summary: string | null;
  readonly title: string;
}

export interface UserPart {
  readonly _tag: "User";
  readonly at: Date;
  readonly by: string;
  readonly delivery: Delivery | null;
  readonly id: string;
  readonly images: readonly RunImage[];
  readonly text: string;
  readonly via: MessageVia;
}

export interface TextPart {
  readonly _tag: "Text";
  readonly id: string;
  readonly streaming: boolean;
  readonly text: string;
}

export interface StepsPart {
  readonly _tag: "Steps";
  readonly endedAt: Date | null;
  readonly id: string;
  readonly startedAt: Date;
  readonly steps: readonly Step[];
}

export interface QuestionPart {
  readonly _tag: "Question";
  readonly answer: { readonly text: string; readonly by: string } | null;
  readonly id: string;
  readonly options: readonly QuestionOption[];
  readonly text: string;
}

export interface PullRequestPart {
  readonly _tag: "PullRequest";
  readonly id: string;
  readonly number: number | null;
  readonly state: PullRequestState;
  readonly title: string | null;
  readonly url: string;
}

export type TranscriptPart =
  | UserPart
  | TextPart
  | StepsPart
  | QuestionPart
  | PullRequestPart;

export interface RunUsage {
  readonly costUsd: number | null;
  readonly model: string | null;
}

export interface Transcript {
  readonly lastSeq: number;
  readonly parts: readonly TranscriptPart[];
  readonly reason: string | null;
  readonly startedAt: Date | null;
  readonly state: RunState;
  readonly updatedAt: Date | null;
  readonly usage: RunUsage;
}

export const emptyTranscript: Transcript = {
  parts: [],
  reason: null,
  state: "queued",
  lastSeq: 0,
  startedAt: null,
  updatedAt: null,
  usage: { model: null, costUsd: null },
};
