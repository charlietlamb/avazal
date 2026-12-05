import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { Panel } from "@/ledger/components/panel/panel";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { InviteDialog } from "@/ledger/features/settings/members/invite-dialog";
import { InvitedSection } from "@/ledger/features/settings/members/invited-section";
import { MemberRow } from "@/ledger/features/settings/members/member-row";
import {
  membersOptions,
  sessionOptions,
} from "@/ledger/queries/settings-queries";

export function MembersPage() {
  const { data: members } = useSuspenseQuery(membersOptions());
  const { data: viewer } = useSuspenseQuery(sessionOptions());
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visibleMembers = members.items.filter(
    (member) =>
      member.name.toLowerCase().includes(needle) ||
      member.email.toLowerCase().includes(needle)
  );
  const manager = viewer.role !== "member";

  return (
    <Panel>
      <Panel.Header>
        <Panel.Title live>Members</Panel.Title>
      </Panel.Header>
      <Settings>
        <Settings.Toolbar>
          <SearchBox
            className="w-65"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search members"
            value={query}
          />
          {manager && <InviteDialog />}
        </Settings.Toolbar>
        <Settings.Section title="Members">
          {visibleMembers.map((member) => (
            <MemberRow
              editable={manager}
              key={member.personId}
              member={member}
            />
          ))}
        </Settings.Section>
        {manager && <InvitedSection needle={needle} />}
      </Settings>
    </Panel>
  );
}
