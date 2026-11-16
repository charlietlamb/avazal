import type {
  ConnectAcceptance,
  ConnectInvitation,
  ConnectInvitationState,
  ConnectPerson,
  ConnectReviewState,
} from "@avazal/schema/chat/connections/connect-invitation";
import { Option, Schema } from "effect";
import {
  type WireAcceptance,
  WireInvite,
  type WireTeam,
  type WireUser,
} from "./connect-wire";

const decodeInvite = Schema.decodeUnknownOption(WireInvite);

const deadline = (at: number | null | undefined) =>
  at === null || at === undefined || at <= 0 ? null : at;

const passed = (at: number | null | undefined, now: number) => {
  const end = deadline(at);
  return end !== null && end < now;
};

const team = (wire: WireTeam) => ({
  id: wire.id,
  name: wire.name || wire.domain || wire.id,
  domain: wire.domain ?? null,
});

const person = (wire: WireUser | undefined): ConnectPerson | null =>
  wire === undefined
    ? null
    : {
        id: wire.id,
        name:
          wire.profile?.display_name ||
          wire.profile?.real_name ||
          wire.real_name ||
          wire.name ||
          wire.id,
        email: wire.profile?.email || null,
        avatarUrl: wire.profile?.image_48 || null,
      };

const acceptanceState = (
  wire: WireAcceptance,
  now: number
): ConnectInvitationState => {
  switch (wire.approval_status) {
    case "approved":
      return "connected";
    case "rejected":
      return "declined";
    case "pending_approval":
      return passed(wire.date_invalid, now) ? "expired" : "awaitingApproval";
    default:
      return "unknown";
  }
};

const reviewOf = (
  wire: WireAcceptance,
  state: ConnectInvitationState,
  reviewer: WireTeam
): ConnectReviewState => {
  if (state === "connected") {
    return "approved";
  }
  const review = wire.reviews.find(
    (item) => item.reviewing_team.id === reviewer.id
  );
  if (review?.type === "approval") {
    return "approved";
  }
  return review?.type === "rejection" ? "declined" : "waiting";
};

const acceptance = (
  wire: WireAcceptance,
  inviting: WireTeam,
  now: number
): ConnectAcceptance => {
  const state = acceptanceState(wire, now);
  return {
    team: team(wire.accepting_team),
    person: person(wire.accepting_user),
    acceptedAt: wire.date_accepted ?? null,
    state,
    reviews: [inviting, wire.accepting_team].map((reviewer) => ({
      team: team(reviewer),
      state: reviewOf(wire, state, reviewer),
    })),
  };
};

const invalidOf = (wire: WireInvite) =>
  wire.date_invalid ?? wire.invite?.date_invalid;

const inviteState = (
  wire: WireInvite,
  first: ConnectAcceptance | undefined,
  now: number
): ConnectInvitationState => {
  const invalidAt = invalidOf(wire);
  if (wire.status === "requested") {
    if (wire.invite_request?.date_denied) {
      return "denied";
    }
    return passed(invalidAt, now) ? "expired" : "requested";
  }
  if (first !== undefined) {
    return first.state;
  }
  if (wire.status === "revoked") {
    return "revoked";
  }
  return wire.status === "expired" || passed(invalidAt, now)
    ? "expired"
    : "awaitingAcceptance";
};

const invitation = (
  wire: WireInvite,
  now: number
): ConnectInvitation | null => {
  const id = wire.id ?? wire.invite?.id;
  const inviting = wire.inviting_team ?? wire.invite?.inviting_team;
  if (id === undefined || inviting === undefined) {
    return null;
  }
  const acceptances = wire.acceptances.map((item) =>
    acceptance(item, inviting, now)
  );
  const channel = wire.invite_payload?.channel ?? wire.channel;
  const recipientEmail =
    wire.recipient_email ?? wire.invite?.recipient_email ?? null;
  return {
    id,
    direction: wire.direction,
    kind: wire.invite_type === "im" ? "dm" : "channel",
    state: inviteState(wire, acceptances[0], now),
    channel:
      channel === undefined
        ? null
        : { id: channel.id, name: channel.name ?? null },
    team: team(inviting),
    invitedBy: person(wire.inviting_user ?? wire.invite?.inviting_user),
    introducedBy: person(wire.invite_payload?.introducing_user),
    recipientEmail,
    viaLink: recipientEmail === null && Boolean(wire.link ?? wire.invite?.link),
    postingOnly: wire.invite_payload?.is_external_limited ?? null,
    message:
      wire.invite_payload?.message ||
      wire.message ||
      wire.invite?.message ||
      null,
    sentAt: deadline(wire.date_created ?? wire.invite?.date_created),
    expiresAt: deadline(invalidOf(wire)),
    acceptances,
  };
};

export const toInvitations = (rows: readonly unknown[], now: number) =>
  rows.flatMap((row) =>
    Option.match(decodeInvite(row), {
      onNone: () => [],
      onSome: (wire) => {
        const mapped = invitation(wire, now);
        return mapped === null ? [] : [mapped];
      },
    })
  );
