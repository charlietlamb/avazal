import type { ChatJob } from "@avazal/chat/domain/jobs";
import type { ChatFollowUp } from "@avazal/chat/ports/chat-provider-types";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Array as Arr } from "effect";

const isRoster = (followUp: ChatFollowUp) => followUp._tag === "FetchRoster";

export const followUpJobs = (
  workspaceId: ChatWorkspaceId,
  followUps: readonly ChatFollowUp[]
): ChatJob[] => {
  const [others, rosters] = Arr.partition(followUps, isRoster);
  return [others, rosters]
    .filter((group) => group.length > 0)
    .map((group) => ({ _tag: "ChatFollowUps", workspaceId, followUps: group }));
};
