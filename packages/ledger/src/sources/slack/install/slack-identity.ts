import { appendIdentities } from "../../../links/store/identity-repository";
import { ActorKey } from "../../../schema/envelope";
import { personOf } from "../../../schema/person-of";
import type { LedgerDb } from "../../../store/ledger-db";
import { storeCall } from "../../../store/store-call";

const SLACK_INSTALL_METHOD = "slack-install";

export interface SlackInstaller {
  readonly slackUserId: string;
  readonly teamId: string;
  readonly userId: string;
}

export const assertSlackInstaller = (
  db: LedgerDb,
  orgId: string,
  { slackUserId, teamId, userId }: SlackInstaller
) =>
  storeCall(() =>
    appendIdentities(db, orgId, [
      {
        actor: ActorKey.make(`slack:user:${teamId}:${slackUserId}`),
        personId: personOf(userId),
        op: "assert",
        tier: "verified",
        confidence: 1,
        method: SLACK_INSTALL_METHOD,
      },
    ])
  );
