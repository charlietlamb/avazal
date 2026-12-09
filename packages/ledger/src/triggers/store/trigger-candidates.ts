import { Effect } from "effect";
import type { LedgerWhen } from "../../schema/trigger";
import type { LedgerReader } from "../../store/ledger-db";
import { audienceOf, sharedOnly } from "../../store/visible";
import type { Candidate, Facts } from "../decide";
import { candidates, type Window } from "./candidates";
import {
  githubConnected,
  organizationChannelKeys,
} from "./organization-shared";
import { slackChannelKey } from "./recorded-slack-channels";
import type { StoredTrigger } from "./trigger-repository";

const inChannels = ({ slack }: Facts, channels: ReadonlySet<string>) =>
  slack?.sourceId !== undefined &&
  channels.has(slackChannelKey(slack.sourceId, slack.channelId));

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
    return found.filter(({ facts }: Candidate) =>
      facts.slack === undefined ? github : inChannels(facts, channels)
    );
  });

export const personalTriggerCandidates = (
  db: LedgerReader,
  orgId: string,
  ownerId: string,
  when: LedgerWhen,
  window: Window
) =>
  candidates(db, audienceOf({ orgId, person: ownerId }), {
    ...window,
    ...(when.sources[0]._tag === "Message" &&
    when.sources[0].conditions.length === 0
      ? { slackMember: ownerId }
      : {}),
  });

export const triggerCandidates = (
  db: LedgerReader,
  orgId: string,
  { draft, ownerId }: Pick<StoredTrigger, "draft" | "ownerId">,
  window: Window
) =>
  draft.scope === "organization"
    ? organizationCandidates(db, orgId, window)
    : personalTriggerCandidates(db, orgId, ownerId, draft.when, window);
