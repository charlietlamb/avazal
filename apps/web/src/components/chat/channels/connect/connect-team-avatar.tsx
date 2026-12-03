import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { avatarToneFor } from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";

export function ConnectTeamAvatar({
  name,
  seed,
}: {
  readonly name: string;
  readonly seed: string;
}) {
  return (
    <Avatar className="rounded-tile" size={28}>
      <Avatar.Fallback tone={avatarToneFor(seed)}>
        {initials(name, seed)}
      </Avatar.Fallback>
    </Avatar>
  );
}
