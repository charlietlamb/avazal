import type { AgentProfile } from "@avazal/schema/tasks/agent-claim";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { avatarToneFor } from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";
import { AgentMark } from "@/components/agents/agent-mark";
import { CaptainAvatar } from "@/components/agents/new-run/captain-avatar";
import { agentAvatar } from "@/tasks/agents/agent-avatar";

export function AgentAvatar({
  profile,
  size = 16,
}: {
  readonly profile: AgentProfile;
  readonly size?: 16 | 20 | 24;
}) {
  const avatar = agentAvatar(profile);
  switch (avatar._tag) {
    case "Captain":
      return (
        <CaptainAvatar
          captain={avatar.captain}
          className="rounded-full"
          size={size}
        />
      );
    case "Picture":
      return (
        <Avatar aria-hidden="true" className="rounded-xs" size={size}>
          {avatar.src === null ? null : (
            <Avatar.Image alt="" src={avatar.src} />
          )}
          <Avatar.Fallback tone={avatarToneFor(profile.name)}>
            {initials(profile.name, profile.name, 1)}
          </Avatar.Fallback>
        </Avatar>
      );
    case "Harness":
      return <AgentMark harness={avatar.harness} size={size} />;
    default:
      return avatar satisfies never;
  }
}
