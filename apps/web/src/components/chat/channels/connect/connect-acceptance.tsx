import type { ConnectAcceptance } from "@avazal/schema/chat/connections/connect-invitation";
import { List } from "@avazal/ui/components/list/list";
import {
  connectDate,
  REVIEW_LOOK,
} from "@/chat/connect/connect-invitation-copy";
import { ConnectStateBadge } from "@/components/chat/channels/connect/connect-state-badge";
import { ConnectTeamAvatar } from "@/components/chat/channels/connect/connect-team-avatar";

export function ConnectAcceptanceCard({
  acceptance,
  now,
}: {
  readonly acceptance: ConnectAcceptance;
  readonly now: Date;
}) {
  const who = acceptance.person?.name ?? "Someone";
  const when =
    acceptance.acceptedAt === null
      ? ""
      : ` · ${connectDate(acceptance.acceptedAt, now)}`;
  return (
    <div className="flex flex-col gap-1.5">
      <h4 className="text-ink-subtle text-xs">
        Accepted by {who} at {acceptance.team.name}
        {when}
      </h4>
      <List aria-label={`Approvals for ${acceptance.team.name}`} density="card">
        {acceptance.reviews.map((review) => (
          <List.Row key={review.team.id}>
            <ConnectTeamAvatar name={review.team.name} seed={review.team.id} />
            <List.Content>
              <List.Title>{review.team.name}</List.Title>
              <List.Description>
                {review.team.domain === null
                  ? "Organization approval"
                  : `${review.team.domain}.slack.com`}
              </List.Description>
            </List.Content>
            <ConnectStateBadge {...REVIEW_LOOK[review.state]} />
          </List.Row>
        ))}
      </List>
    </div>
  );
}
