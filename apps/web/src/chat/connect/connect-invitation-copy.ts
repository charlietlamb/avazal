import type {
  ConnectInvitation,
  ConnectInvitationState,
  ConnectReviewState,
} from "@avazal/schema/chat/connections/connect-invitation";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import { format, isSameYear } from "date-fns";

interface Look {
  readonly label: string;
  readonly tone: StatusTone;
}

export const STATE_LOOK: Readonly<Record<ConnectInvitationState, Look>> = {
  awaitingAcceptance: { label: "Awaiting acceptance", tone: "neutral" },
  awaitingApproval: { label: "Awaiting approval", tone: "warning" },
  connected: { label: "Connected", tone: "ok" },
  declined: { label: "Declined", tone: "error" },
  expired: { label: "Expired", tone: "neutral" },
  revoked: { label: "Revoked", tone: "neutral" },
  requested: { label: "Requested", tone: "warning" },
  denied: { label: "Request denied", tone: "error" },
  unknown: { label: "Awaiting confirmation", tone: "neutral" },
};

export const REVIEW_LOOK: Readonly<Record<ConnectReviewState, Look>> = {
  approved: { label: "Approved", tone: "ok" },
  declined: { label: "Declined", tone: "error" },
  waiting: { label: "Awaiting approval", tone: "warning" },
};

export const connectDate = (seconds: number, now: Date) => {
  const at = new Date(seconds * 1000);
  return format(at, isSameYear(at, now) ? "EEE d MMM" : "d MMM yyyy");
};

const recipient = (invitation: ConnectInvitation) => {
  if (invitation.direction === "incoming") {
    return "This workspace";
  }
  if (invitation.recipientEmail !== null) {
    return invitation.recipientEmail;
  }
  return invitation.viaLink ? "Anyone with the link" : null;
};

export const otherTeam = (invitation: ConnectInvitation) => {
  const team =
    invitation.direction === "incoming"
      ? invitation.team
      : invitation.acceptances[0]?.team;
  if (team !== undefined) {
    return { name: team.name, seed: team.id };
  }
  const name = recipient(invitation) ?? "External organization";
  return { name, seed: name };
};

export const destination = (invitation: ConnectInvitation) => {
  if (invitation.kind === "dm") {
    return "Direct message";
  }
  return invitation.channel?.name ? `#${invitation.channel.name}` : "Channel";
};

const ENDED: ReadonlySet<ConnectInvitationState> = new Set([
  "expired",
  "revoked",
]);

const deadlineLine = (invitation: ConnectInvitation, now: Date) => {
  if (invitation.expiresAt === null) {
    return null;
  }
  const at = connectDate(invitation.expiresAt, now);
  if (ENDED.has(invitation.state)) {
    return `${invitation.state === "revoked" ? "Revoked" : "Expired"} ${at}`;
  }
  return invitation.state === "awaitingAcceptance" ? `Expires ${at}` : null;
};

export const invitationSummary = (invitation: ConnectInvitation, now: Date) => {
  const by = invitation.invitedBy?.name;
  const verb = invitation.direction === "incoming" ? "From" : "Sent by";
  const sent =
    invitation.sentAt === null ? null : connectDate(invitation.sentAt, now);
  return [
    by === undefined ? null : `${verb} ${by}`,
    deadlineLine(invitation, now) ?? sent,
  ]
    .filter((part) => part !== null)
    .join(" · ");
};

const permission = (invitation: ConnectInvitation) => {
  if (invitation.kind === "dm" || invitation.postingOnly === null) {
    return null;
  }
  return invitation.postingOnly
    ? "Can post, but can’t invite others"
    : "Can post and invite others";
};

const person = (invitation: ConnectInvitation) => {
  const by = invitation.invitedBy;
  if (by === null) {
    return invitation.team.name;
  }
  const email = by.email === null ? "" : ` (${by.email})`;
  return `${by.name}${email} at ${invitation.team.name}`;
};

export const invitationFacts = (invitation: ConnectInvitation, now: Date) =>
  [
    { title: "From", value: person(invitation) },
    { title: "To", value: recipient(invitation) },
    { title: "Where", value: destination(invitation) },
    { title: "Permission", value: permission(invitation) },
    {
      title: "Introduced by",
      value: invitation.introducedBy?.name ?? null,
    },
    { title: "Message", value: invitation.message },
    {
      title: "Sent",
      value:
        invitation.sentAt === null ? null : connectDate(invitation.sentAt, now),
    },
    { title: "Deadline", value: deadlineLine(invitation, now) },
  ].flatMap(({ title, value }) => (value === null ? [] : [{ title, value }]));
