import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { showsSampleData } from "@/ledger/api/ledger";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { Panel } from "@/ledger/components/panel/panel";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { InviteDialog } from "@/ledger/features/settings/members/invite-dialog";
import { InviteRow } from "@/ledger/features/settings/members/invite-row";
import { MemberRow } from "@/ledger/features/settings/members/member-row";
import {
  invitesOptions,
  membersOptions,
} from "@/ledger/queries/settings-queries";

export function MembersPage() {
  const { data: members } = useSuspenseQuery(membersOptions());
  const { data: invites } = useSuspenseQuery(invitesOptions());
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visibleMembers = members.items.filter(
    (member) =>
      member.name.toLowerCase().includes(needle) ||
      member.email.toLowerCase().includes(needle)
  );
  const visibleInvites = invites.items.filter((invite) =>
    invite.email.toLowerCase().includes(needle)
  );

  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Members</Panel.Title>
      </Panel.Header>
      <Settings>
        <Settings.Toolbar>
          <SearchBox
            className="w-65"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search members"
            value={query}
          />
          {showsSampleData && <InviteDialog />}
        </Settings.Toolbar>
        <Settings.Section title="Members">
          {visibleMembers.map((member) => (
            <MemberRow key={member.personId} member={member} />
          ))}
        </Settings.Section>
        {showsSampleData && visibleInvites.length > 0 && (
          <Settings.Section title="Invited">
            {visibleInvites.map((invite) => (
              <InviteRow invite={invite} key={invite.id} />
            ))}
          </Settings.Section>
        )}
      </Settings>
    </Panel>
  );
}
