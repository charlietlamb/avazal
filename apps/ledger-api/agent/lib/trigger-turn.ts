import type { SlackAsker } from "@avazal/ledger/agent/agent-askers";

const NO_REPLY = "no_reply";

interface TurnBody {
  readonly asker?: SlackAsker;
  readonly message: string;
}

interface StreamEvent {
  readonly data?: unknown;
  readonly type: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

const askerOf = (value: unknown): SlackAsker | undefined =>
  isRecord(value) && isText(value.teamId) && isText(value.userId)
    ? { teamId: value.teamId, userId: value.userId }
    : undefined;

export const turnBodyOf = (body: unknown): TurnBody | undefined => {
  if (!(isRecord(body) && isText(body.message))) {
    return;
  }
  const asker = askerOf(body.asker);
  return asker === undefined
    ? { message: body.message }
    : { message: body.message, asker };
};

export const askerAuth = ({ teamId, userId }: SlackAsker) => ({
  authenticator: "avazal-trigger",
  issuer: `slack:${teamId}`,
  principalId: `slack:${teamId}:${userId}`,
  principalType: "user",
  attributes: { team_id: teamId, user_id: userId },
});

export const heldBy = ({ type, data }: StreamEvent) => {
  if (
    type !== "call.requested" ||
    !isRecord(data) ||
    !isRecord(data.capability) ||
    data.capability.name !== NO_REPLY
  ) {
    return;
  }
  const reason = isRecord(data.input) ? data.input.reason : undefined;
  return typeof reason === "string" ? reason : "";
};
