import type { LinkEvidence, LinkMethod, LinkRel } from "./link";

export interface Proposal {
  readonly evidence: LinkEvidence;
  readonly from: string;
  readonly fromSubject: string;
  readonly method: LinkMethod;
  readonly rel: LinkRel;
  readonly to: string;
}

export interface MentionSignal {
  readonly ambiguity: number;
  readonly hedged: boolean;
  readonly inFile: boolean;
  readonly kind: "url" | "key" | "repo-number" | "pr-number";
  readonly question: boolean;
}

export interface ScoreRequest {
  readonly eventId: string;
  readonly mention?: MentionSignal;
  readonly source: string;
  readonly target: string;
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
