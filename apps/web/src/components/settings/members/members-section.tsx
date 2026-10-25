import { permits } from "@avazal/schema/access/org-permissions";
import { Button } from "@avazal/ui/components/button";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { InviteDialog } from "@/components/settings/members/invite-dialog";
import {
  MemberLists,
  MemberListsPlaceholder,
} from "@/components/settings/members/member-lists";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import {
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/settings-queries";
import { useMemberActions } from "@/settings/use-members";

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
      <InviteDialog
        invite={actions.invite}
        onClose={() => setInviting(false)}
        open={inviting}
      />
    </SettingsSection>
  );
}
