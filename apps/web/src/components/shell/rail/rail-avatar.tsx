import type { ReactNode } from "react";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { ContactAvatar } from "@/contacts/contact-avatar";

export function RailAvatar({
  children = null,
  user,
}: {
  readonly children?: ReactNode;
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
        size={24}
      />
      {children}
    </span>
  );
}
