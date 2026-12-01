import type { Captain } from "@avazal/schema/agents/runs/harness";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import {
  type AvatarSize,
  avatarToneFor,
} from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";
import { cn } from "@avazal/ui/lib/utils";

export function CaptainAvatar({
  captain,
  className,
  size = 16,
}: {
  readonly captain: Pick<Captain, "avatar" | "id" | "name">;
  readonly className?: string;
  readonly size?: AvatarSize;
}) {
  const { background, emoji, picture } = captain.avatar;
  const fill =
    background === null ? undefined : { backgroundColor: background };
  return (
    <Avatar
      aria-hidden="true"
      className={cn("rounded-xs", className)}
      size={size}
      style={fill}
    >
      {picture === null ? null : <Avatar.Image alt="" src={picture} />}
      <Avatar.Fallback style={fill} tone={avatarToneFor(captain.id)}>
        {emoji ?? initials(captain.name, captain.id, 1)}
      </Avatar.Fallback>
    </Avatar>
  );
}
