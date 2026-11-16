import type {
  ConnectCommand,
  ConnectInvite,
} from "@avazal/schema/chat/connections/connect";
import type { ConnectInvitation } from "@avazal/schema/chat/connections/connect-invitation";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { connectActions } from "@/chat/connect/connect-admin-actions";
import {
  destination,
  invitationFacts,
  otherTeam,
  STATE_LOOK,
} from "@/chat/connect/connect-invitation-copy";
import { ConnectAcceptanceCard } from "@/components/chat/channels/connect/connect-acceptance";
import { ConnectStateBadge } from "@/components/chat/channels/connect/connect-state-badge";

export function ConnectInvitationDetails({
  admin,
  canInvite,
  invitation,
  onBack,
  onReview,
}: {
  readonly admin: ConnectInvite | undefined;
  readonly canInvite: boolean;
  readonly invitation: ConnectInvitation;
  readonly onBack: () => void;
  readonly onReview: (command: ConnectCommand, summary: string) => void;
}) {
  const now = new Date();
  const actions = connectActions(admin, canInvite);
  return (
    <section
      aria-label={`Invitation ${otherTeam(invitation).name}`}
      className="flex flex-col gap-4"
    >
      <div className="flex items-center gap-2">
        <Button
          aria-label="Back to invitations"
          onClick={onBack}
          size="mail"
          variant="ghost"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-3.5" />
        </Button>
        <h3 className="mr-auto truncate font-medium text-ink text-label">
          {otherTeam(invitation).name} · {destination(invitation)}
        </h3>
        <ConnectStateBadge {...STATE_LOOK[invitation.state]} />
      </div>
      <List aria-label="Invitation details" density="ruled">
        {invitationFacts(invitation, now).map((fact) => (
          <List.Row key={fact.title}>
            <List.Content>
              <List.Title>{fact.title}</List.Title>
              <List.Description className="break-words">
                {fact.value}
              </List.Description>
            </List.Content>
          </List.Row>
        ))}
      </List>
      {invitation.acceptances.map((acceptance) => (
        <ConnectAcceptanceCard
          acceptance={acceptance}
          key={acceptance.team.id}
          now={now}
        />
      ))}
      {actions.length === 0 ? null : (
        <div className="flex flex-wrap justify-end gap-2">
          {actions.map((action) => (
            <Button
              key={action.key}
              onClick={() => onReview(action.command, action.summary)}
              size="mail"
              variant={action.variant}
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}
