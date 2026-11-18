import type { Captain } from "@avazal/schema/agents/runs/harness";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { avatarToneFor } from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";

export function CaptainAvatar({ captain }: { readonly captain: Captain }) {
  return (
    <Avatar aria-hidden="true" className="rounded-full" size={16}>
      <Avatar.Fallback tone={avatarToneFor(captain.id)}>
        {initials(captain.name, captain.id, 1)}
      </Avatar.Fallback>
    </Avatar>
  );
}
