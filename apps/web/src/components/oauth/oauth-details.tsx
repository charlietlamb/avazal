import type { ReactNode } from "react";
import { OAuthRow } from "@/components/oauth/oauth-row";
import type { OAuthUser } from "@/components/oauth/oauth-types";
import { ContactAvatar } from "@/contacts/contact-avatar";

export function OAuthDetails({
  user,
  workspace,
}: {
  readonly user: OAuthUser;
  readonly workspace: ReactNode;
}) {
  return (
    <OAuthRow label="Account">
      <span className="flex min-w-0 items-center gap-2">
        <ContactAvatar
          email={user.email}
          image={user.image}
          name={user.name}
          owner
        />
        <span className="truncate">{user.email}</span>
      </span>
      {workspace}
    </OAuthRow>
  );
}
