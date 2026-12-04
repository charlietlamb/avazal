import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import type { FakeState } from "../fake-state";
import { issueTrigger } from "../views/views-state";
import { type JsonObject, nextSequence } from "../workspace/workspace-state";
import { pushOverSocket } from "./socket";

const SOCKET_REPLY_TIMEOUT_MS = 3000;

export type FakeInteractionDelivery =
  | {
      readonly transport: "socket";
      readonly envelopeId: string;
      readonly reply: unknown;
      readonly triggerId: string;
    }
  | {
      readonly transport: "webhook";
      readonly body: string;
      readonly status: number | "unreachable";
      readonly triggerId: string;
    }
  | { readonly transport: "none"; readonly triggerId: string };

const userOf = (payload: JsonObject) => {
  const { user } = payload;
  return typeof user === "object" &&
    user !== null &&
    "id" in user &&
    typeof user.id === "string"
    ? user.id
    : "";
};

const socketReply = (state: FakeState, envelopeId: string) =>
  new Promise<unknown>((resolve) => {
    const timer = setTimeout(() => {
      state.hub.replies.delete(envelopeId);
      resolve(undefined);
    }, SOCKET_REPLY_TIMEOUT_MS);
    state.hub.replies.set(envelopeId, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

const postForm = async (
  state: FakeState,
  now: number,
  payload: JsonObject,
  triggerId: string
): Promise<FakeInteractionDelivery> => {
  const target = state.interactivity;
  if (target === undefined) {
    return { transport: "none", triggerId };
  }
  const body = new URLSearchParams({
    payload: JSON.stringify(payload),
  }).toString();
  const timestamp = String(Math.floor(now / 1000));
  try {
    const response = await fetch(target.url, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "x-slack-request-timestamp": timestamp,
        "x-slack-signature": signBody(target.signingSecret, timestamp, body),
      },
      body,
    });
    return {
      transport: "webhook",
      status: response.status,
      body: await response.text(),
      triggerId,
    };
  } catch {
    return { transport: "webhook", status: "unreachable", body: "", triggerId };
  }
};

export const deliverInteraction = async (
  state: FakeState,
  now: number,
  payload: JsonObject
): Promise<FakeInteractionDelivery> => {
  const { workspace, config, views } = state;
  const triggerId = issueTrigger(
    views,
    userOf(payload),
    now,
    nextSequence(workspace)
  );
  const signed: JsonObject = {
    token: config.verificationToken,
    api_app_id: config.apiAppId,
    team: { id: workspace.team.id, domain: workspace.team.domain },
    ...payload,
    trigger_id: triggerId,
  };
  const envelopeId = pushOverSocket(state.hub, signed, {}, "interactive");
  if (envelopeId === undefined) {
    return postForm(state, now, signed, triggerId);
  }
  return {
    transport: "socket",
    envelopeId,
    reply: await socketReply(state, envelopeId),
    triggerId,
  };
};
