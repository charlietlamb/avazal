import type { Captain } from "@avazal/schema/agents/runs/harness";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { avatarToneFor } from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";

export function CaptainAvatar({ captain }: { readonly captain: Captain }) {
  const { background, emoji, picture } = captain.avatar;
  const fill =
    background === null ? undefined : { backgroundColor: background };
  return (
    <Avatar aria-hidden="true" className="rounded-xs" size={16} style={fill}>
      {picture === null ? null : <Avatar.Image alt="" src={picture} />}
      <Avatar.Fallback style={fill} tone={avatarToneFor(captain.id)}>
        {emoji ?? initials(captain.name, captain.id, 1)}
      </Avatar.Fallback>
    </Avatar>
  );
}
