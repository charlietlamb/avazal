import type { ConnectInvitation } from "@avazal/schema/chat/connections/connect-invitation";
import { List } from "@avazal/ui/components/list/list";
import {
  destination,
  invitationSummary,
  otherTeam,
  STATE_LOOK,
} from "@/chat/connect/connect-invitation-copy";
import { ConnectStateBadge } from "@/components/chat/channels/connect/connect-state-badge";
import { ConnectTeamAvatar } from "@/components/chat/channels/connect/connect-team-avatar";

export function ConnectInvitationRow({
  invitation,
  now,
  onOpen,
}: {
  readonly invitation: ConnectInvitation;
  readonly now: Date;
  readonly onOpen: () => void;
}) {
  const side = otherTeam(invitation);
  const title = `${side.name} · ${destination(invitation)}`;
  return (
    <List.Row value={invitation.id}>
      <List.RowLink
        aria-label={`Open invitation: ${title}`}
        render={<button onClick={onOpen} type="button" />}
      />
      <ConnectTeamAvatar {...side} />
      <List.Content>
        <List.Title>{title}</List.Title>
        <List.Description>
          {invitationSummary(invitation, now)}
        </List.Description>
      </List.Content>
      <ConnectStateBadge {...STATE_LOOK[invitation.state]} />
    </List.Row>
  );
}
