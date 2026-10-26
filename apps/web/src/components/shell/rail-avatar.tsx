import type { ReactNode } from "react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import type { SidebarUserInfo } from "@/components/shell/account-menu-items";

export function RailAvatar({
  badge = null,
  user,
}: {
  readonly badge?: ReactNode;
  readonly user: SidebarUserInfo | null;
}) {
  if (user === null) {
    return <span className="flex size-7.5 rounded-md bg-avatar-gray" />;
  }
  return (
    <span className="relative flex">
      <ContactAvatar
        className="size-7.5 rounded-md font-semibold text-label leading-4"
        email={user.email}
        image={user.image}
        name={user.name}
        owner
        size="user"
      />
      {badge}
    </span>
  );
}
