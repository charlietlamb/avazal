import type { LogTier } from "../../schema/tier";
import type { Names, Provenance } from "../model/rows";
import type { Rule } from "../model/rule";

export interface Span {
  readonly end: number;
  readonly start: number;
}

export interface Evidence {
  readonly cue?: string;
  readonly eventId: string;
  readonly path: string;
  readonly pattern?: string;
  readonly provenance: Provenance;
  readonly span?: Span;
}

export interface Found {
  readonly evidence: readonly Evidence[];
  readonly from: string;
  readonly rel: string;
  readonly rule: Rule;
  readonly tier: LogTier;
  readonly to: string;
}

export interface Candidate {
  readonly evidence: readonly Evidence[];
  readonly rule: Rule;
  readonly to: string;
}

export interface Extraction {
  readonly candidates: readonly Candidate[];
  readonly conflicts: readonly string[];
  readonly links: readonly Found[];
  readonly names: Names;
  readonly ownerLinked: boolean;
}
