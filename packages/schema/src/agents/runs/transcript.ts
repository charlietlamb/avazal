import type { Risk } from "@avazal/agent-api/risk";
import type { Delivery } from "@avazal/harnesses/schema/harness";
import type {
  MessageVia,
  PullRequestState,
  QuestionOption,
  StepKind,
  StepOutcome,
} from "@avazal/harnesses/schema/harness-event";
import type { RunImage } from "@avazal/harnesses/schema/image";
import type { RunState } from "@avazal/harnesses/schema/run-state";
import type { ArtifactId, ArtifactItem, ArtifactKind } from "./artifacts";
import type {
  AskAction,
  AskDecision,
  Outcome,
  ReportStatus,
  UndoToken,
} from "./events";

export interface Step {
  readonly detail: string | null;
  readonly id: string;
  readonly kind: StepKind;
  readonly outcome: StepOutcome | "running";
  readonly output: string;
  readonly risk: Risk | null;
  readonly summary: string | null;
  readonly title: string;
  readonly undo: UndoToken | null;
  readonly undoneBy: string | null;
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

export interface QuestionAnswer {
  readonly by: string;
  readonly decision: AskDecision | null;
  readonly text: string;
}

export interface QuestionPart {
  readonly _tag: "Question";
  readonly action: AskAction | null;
  readonly answer: QuestionAnswer | null;
  readonly approval?: true;
  readonly detail: string | null;
  readonly id: string;
  readonly link: string | null;
  readonly options: readonly QuestionOption[];
  readonly text: string;
}

export interface ReportPart {
  readonly _tag: "Report";
  readonly id: "report";
  readonly outcomes: readonly Outcome[];
  readonly source: "agent" | "fallback";
  readonly status: ReportStatus;
  readonly summary: string;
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
  | PullRequestPart
  | ReportPart;

export interface RunArtifact {
  readonly id: ArtifactId;
  readonly items: readonly ArtifactItem[];
  readonly kind: ArtifactKind;
  readonly title: string;
}

export interface RunUsage {
  readonly costUsd: number | null;
  readonly model: string | null;
}

export interface Transcript {
  readonly artifacts: readonly RunArtifact[];
  readonly lastSeq: number;
  readonly parts: readonly TranscriptPart[];
  readonly reason: string | null;
  readonly startedAt: Date | null;
  readonly state: RunState;
  readonly updatedAt: Date | null;
  readonly usage: RunUsage;
}

export const emptyTranscript: Transcript = {
  artifacts: [],
  parts: [],
  reason: null,
  state: "queued",
  lastSeq: 0,
  startedAt: null,
  updatedAt: null,
  usage: { model: null, costUsd: null },
};
