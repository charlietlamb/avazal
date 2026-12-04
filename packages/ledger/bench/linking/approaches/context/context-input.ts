import type { LinkJudgeShape } from "../../../../src/links/judge";
import type { LinkInput } from "../../../../src/links/link-input";
import type { LinkDecision } from "../../arena/contract";

export interface Membership {
  readonly subject: string;
  readonly work: string;
}

export interface ContextInput {
  readonly confirmed: readonly Membership[];
  readonly events: readonly LinkInput[];
  readonly membership: readonly Membership[];
}

export type Judge = LinkJudgeShape["decide"];
export type Decision = LinkDecision;
