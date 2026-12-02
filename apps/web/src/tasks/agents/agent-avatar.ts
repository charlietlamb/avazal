import type {
  CaptainSnapshot,
  HarnessId,
} from "@avazal/schema/agents/runs/harness";
import type { AgentProfile } from "@avazal/schema/tasks/agent-claim";

export type AgentAvatarSpec =
  | { readonly _tag: "Captain"; readonly captain: CaptainSnapshot }
  | { readonly _tag: "Picture"; readonly src: string | null }
  | { readonly _tag: "Harness"; readonly harness: HarnessId };

export const agentAvatar = ({
  captain,
  harness,
  picture,
}: AgentProfile): AgentAvatarSpec => {
  if (captain !== null) {
    return { _tag: "Captain", captain };
  }
  if (picture === null && harness !== null) {
    return { _tag: "Harness", harness };
  }
  return { _tag: "Picture", src: picture };
};
