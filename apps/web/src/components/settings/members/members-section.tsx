import { permits } from "@avazal/schema/access/org-permissions";
import { Button } from "@avazal/ui/components/buttons/button";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { InviteDialog } from "@/components/settings/members/invite-dialog";
import {
  MemberLists,
  MemberListsPlaceholder,
} from "@/components/settings/members/member-lists";
import {
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/api/settings-queries";
import { useMemberActions } from "@/settings/members/use-members";

export function MembersSection() {
  const settings = useQuery(organizationSettingsQuery);
  const organization = useQuery(fullOrganizationQuery);
  const [inviting, setInviting] = useState(false);
  const actions = useMemberActions();
  const manager =
    settings.data !== undefined &&
    permits(settings.data.role, { invitation: ["create"] });
  return (
    <SettingsSection
      actions={
        manager ? (
          <Button
            className="gap-1.5"
            onClick={() => setInviting(true)}
            size="mail"
            variant="brand"
          >
            <PlusIcon className="size-3" />
            Invite
          </Button>
        ) : null
      }
      description={
        manager
          ? "Invite teammates and decide what they can change."
          : "Everyone in this workspace. Owners and admins manage access."
      }
      section="members"
    >
      <SettingsQueryState
        noun="members"
        placeholder={<MemberListsPlaceholder />}
        query={organization}
      >
        {(workspace) =>
          settings.data ? (
            <MemberLists
              actions={actions}
              manager={manager}
              settings={settings.data}
              workspace={workspace}
            />
          ) : null
        }
      </SettingsQueryState>
      <InviteDialog onClose={() => setInviting(false)} open={inviting} />
    </SettingsSection>
  );
}
