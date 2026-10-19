import type {
  Classification,
  ClassificationSource,
} from "@avazal/schema/mail-ai";

export interface StoredClassification {
  readonly fromPerson: number | null;
  readonly needsReply: number | null;
  readonly source: ClassificationSource;
  readonly tab: string;
}

const isModelDecision = (source: ClassificationSource) =>
  source === "jev" || source === "rule";

export const standsWithoutOverride = (
  existing: StoredClassification | undefined
) => existing !== undefined && isModelDecision(existing.source);

export const supersedes = (
  next: Classification,
  existing: StoredClassification | undefined
) => {
  if (existing === undefined) {
    return true;
  }
  if (isModelDecision(existing.source) && isModelDecision(next.source)) {
    return false;
  }
  return (
    existing.tab !== next.tab ||
    existing.source !== next.source ||
    existing.fromPerson !== next.fromPerson ||
    existing.needsReply !== next.needsReply
  );
};
