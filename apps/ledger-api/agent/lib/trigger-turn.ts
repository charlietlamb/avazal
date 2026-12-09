import type { SlackAsker } from "@avazal/ledger/agent/agent-askers";

const NO_REPLY = "no_reply";
export const POST_IN = "post_in";

export const postInSpec = {
  description:
    "Post this trigger's messages in channels instead of sending them to the owner. Only on a `trigger_saved` event, for channels the instruction explicitly asks to post or send in.",
  inputSchema: {
    type: "object",
    properties: {
      channels: {
        type: "array",
        items: { type: "string" },
        minItems: 1,
        description: "Channels as the instruction names them, like #shipped.",
      },
    },
    required: ["channels"],
    additionalProperties: false,
  },
} as const;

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

const requested = (name: string, { type, data }: StreamEvent) =>
  type === "call.requested" &&
  isRecord(data) &&
  isRecord(data.capability) &&
  data.capability.name === name
    ? { input: isRecord(data.input) ? data.input : {} }
    : undefined;

export const heldBy = (event: StreamEvent) => {
  const call = requested(NO_REPLY, event);
  if (call === undefined) {
    return;
  }
  const { reason } = call.input;
  return typeof reason === "string" ? reason : "";
};

export const postedIn = (event: StreamEvent) => {
  const call = requested(POST_IN, event);
  if (call === undefined) {
    return;
  }
  const { channels } = call.input;
  return Array.isArray(channels) ? channels.filter(isText) : [];
};
