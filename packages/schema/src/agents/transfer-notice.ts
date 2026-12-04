import type { Notice } from "../chat/notices/notice";
import { WORKSPACE_PATHS } from "../public/workspace-path";
import type { AgentIdentity, IdentityTransfer } from "./identity";

const bodyOf = ({ fromName, byNewOwner }: IdentityTransfer) =>
  `${byNewOwner ? `You removed ${fromName}` : `${fromName} left`}, so their org identity moved to you. ${fromName}’s keys for it were revoked. Mint new ones to keep scripts posting.`;

export const transferNotices = (
  identities: readonly AgentIdentity[],
  viewerId: string
): readonly Notice[] =>
  identities.flatMap(({ id, name, ownerUserId, transfer }) =>
    transfer === null || ownerUserId !== viewerId
      ? []
      : [
          {
            id: `identity:${id}:transferred:${transfer.at.getTime()}`,
            reason: "agent",
            delivery: "native",
            inApp: true,
            at: transfer.at,
            title: `${name} now belongs to you`,
            body: bodyOf(transfer),
            path: WORKSPACE_PATHS.agentSettings,
            place: null,
          },
        ]
  );
