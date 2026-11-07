import type { ImportBackfill } from "@avazal/schema/chat/messages/import";

export interface BackfillColumns {
  readonly claimedElsewhere: boolean;
  readonly completedAt: Date | null;
  readonly progressAt: Date | null;
}

export const backfillPhaseOf = (row: BackfillColumns): ImportBackfill => {
  if (row.completedAt !== null) {
    return "complete";
  }
  if (row.claimedElsewhere) {
    return "claimed";
  }
  return row.progressAt === null ? "fresh" : "partial";
};
