import type { FixtureState } from "@/components/dev/dev-states";
import { FIXTURE_NOW } from "@/components/dev/mail/fixtures/mail-fixture-builders";

import { UNDRAFTED_THREAD_ID } from "@/components/dev/mail/fixtures/mail-fixtures-drafting";
import { DRAFT_SLOW_MS, type DraftRequest } from "@/mail/drafts/draft-view";

const writingSince = (startedAt: Date): Record<string, DraftRequest> => ({
  [UNDRAFTED_THREAD_ID]: { status: "writing", baseline: "none", startedAt },
});

export const fixtureDraftRequests = (
  state: FixtureState
): Readonly<Record<string, DraftRequest>> => {
  if (state === "draft-writing") {
    return writingSince(FIXTURE_NOW);
  }
  if (state === "draft-slow") {
    return writingSince(new Date(FIXTURE_NOW.getTime() - DRAFT_SLOW_MS));
  }
  return {};
};
