import type { LinkEvidence, LinkMethod, LinkRel } from "./link";

export interface Proposal {
  readonly from: string;
  readonly fromSubject: string;
  readonly to: string;
  readonly rel: LinkRel;
  readonly method: LinkMethod;
  readonly evidence: LinkEvidence;
}

export interface MentionSignal {
  readonly kind: "url" | "key" | "repo-number" | "pr-number";
  readonly hedged: boolean;
  readonly question: boolean;
  readonly inFile: boolean;
  readonly ambiguity: number;
}

export interface ScoreRequest {
  readonly source: string;
  readonly target: string;
  readonly eventId: string;
  readonly mention?: MentionSignal;
}

export interface Findings {
  readonly proposals: Proposal[];
  readonly requests: ScoreRequest[];
}

export const emptyFindings = (): Findings => ({ proposals: [], requests: [] });

export const merge = (into: Findings, from: Findings) => {
  into.proposals.push(...from.proposals);
  into.requests.push(...from.requests);
  return into;
};
