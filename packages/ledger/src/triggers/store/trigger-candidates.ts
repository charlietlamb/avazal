import { Effect } from "effect";
import type { LedgerReader } from "../../store/ledger-db";
import { audienceOf, sharedOnly } from "../../store/visible";
import type { Candidate, Facts } from "../decide";
import { candidates, type Window } from "./candidates";
import {
  githubConnected,
  organizationChannelKeys,
  sharedChannelKey,
} from "./organization-shared";
import type { StoredTrigger } from "./trigger-repository";

const organizationCandidates = (
  db: LedgerReader,
  orgId: string,
  window: Window
) =>
  Effect.gen(function* () {
    const [found, channels, github] = yield* Effect.all([
      candidates(db, sharedOnly(orgId), window),
      organizationChannelKeys(db, orgId),
      githubConnected(db, orgId),
    ]);
    const shared = ({ slack }: Facts) =>
      slack === undefined
        ? github
        : slack.sourceId !== undefined &&
          channels.has(sharedChannelKey(slack.sourceId, slack.channelId));
    return found.filter(({ facts }: Candidate) => shared(facts));
  });

export const triggerCandidates = (
  db: LedgerReader,
  orgId: string,
  { draft, ownerId }: Pick<StoredTrigger, "draft" | "ownerId">,
  window: Window
) =>
  draft.scope === "organization"
    ? organizationCandidates(db, orgId, window)
    : candidates(db, audienceOf({ orgId, person: ownerId }), window);
