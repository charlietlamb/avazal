import { type Effect, Schema } from "effect";
import type { JudgeError, LinkJudgeShape } from "../../../src/links/judge";
import { type EdgeTier, LinkRel } from "../../../src/links/link";
import type { LinkInput } from "../../../src/links/link-input";
import type { EmbedError, LinkEmbedder } from "../../../src/links/semantic";
import type { HardPerson } from "../../fixtures/linking/hard-set";

export const LinkDecision = Schema.Struct({
  level: Schema.Literal("work", "exact"),
  target: Schema.String,
  relation: LinkRel,
  confidence: Schema.Number.pipe(Schema.between(0, 1)),
  abstain: Schema.optional(Schema.Boolean),
  evidence: Schema.Array(Schema.String),
});
export type LinkDecision = typeof LinkDecision.Type;

export interface PriorLink {
  readonly at: string;
  readonly from: string;
  readonly rel: LinkRel;
  readonly tier: EdgeTier;
  readonly to: string;
}

export interface ViewWorkItem {
  readonly anchor: string;
  readonly subjects: readonly string[];
}

export interface AsOfView {
  readonly at: string;
  readonly events: readonly LinkInput[];
  readonly focal: LinkInput;
  readonly links: () => readonly PriorLink[];
  readonly members: readonly HardPerson[];
  readonly orgId: string;
  readonly workItems: () => readonly ViewWorkItem[];
}

export type JevClient = LinkJudgeShape;

export interface LinkApproach {
  readonly decide: (
    focal: LinkInput,
    view: AsOfView,
    jev: JevClient
  ) => Effect.Effect<
    readonly LinkDecision[],
    JudgeError | EmbedError,
    LinkEmbedder
  >;
  readonly name: string;
  readonly version: string;
}
