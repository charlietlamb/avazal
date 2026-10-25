import { createHmac } from "node:crypto";
import type { DeliveryTarget, FakeState } from "./fake-state";
import type { FakeEvent } from "./messages";
import { pushOverSocket, type SocketRetry } from "./socket";
import { type JsonObject, nextSequence } from "./workspace-state";

interface Authorization {
  readonly enterprise_id: null;
  readonly is_bot: false;
  readonly is_enterprise_install: false;
  readonly team_id: string;
  readonly user_id: string;
}

export interface Envelope {
  readonly api_app_id: string;
  readonly authorizations: readonly Authorization[];
  readonly event: JsonObject;
  readonly event_context: string;
  readonly event_id: string;
  readonly event_time: number;
  readonly is_ext_shared_channel: false;
  readonly team_id: string;
  readonly token: string;
  readonly type: "event_callback";
}

export type FakeDelivery =
  | { readonly transport: "socket"; readonly envelopeId: string }
  | { readonly transport: "webhook"; readonly status: number | "unreachable" }
  | { readonly transport: "none" };

export const buildEnvelope = (
  state: FakeState,
  now: number,
  emitted: FakeEvent
): Envelope => {
  const sequence = nextSequence(state.workspace);
  const teamId = state.workspace.team.id;
  return {
    token: state.config.verificationToken,
    team_id: teamId,
    api_app_id: state.config.apiAppId,
    event: emitted.event,
    type: "event_callback",
    event_id: `Ev0FAKE${String(sequence).padStart(8, "0")}`,
    event_time: Math.floor(now / 1000),
    authorizations: emitted.userIds.map((userId) => ({
      enterprise_id: null,
      team_id: teamId,
      user_id: userId,
      is_bot: false,
      is_enterprise_install: false,
    })),
    is_ext_shared_channel: false,
    event_context: `4-fake-${sequence}`,
  };
};

const signatureOf = (signingSecret: string, timestamp: string, body: string) =>
  `v0=${createHmac("sha256", signingSecret).update(`v0:${timestamp}:${body}`).digest("hex")}`;

const postToWebhook = async (
  target: DeliveryTarget,
  envelope: Envelope,
  now: number,
  retry: SocketRetry
): Promise<FakeDelivery> => {
  const body = JSON.stringify(envelope);
  const timestamp = String(Math.floor(now / 1000));
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-slack-request-timestamp": timestamp,
    "x-slack-signature": signatureOf(target.signingSecret, timestamp, body),
  };
  if (retry.retryNum !== undefined) {
    headers["x-slack-retry-num"] = String(retry.retryNum);
    headers["x-slack-retry-reason"] = retry.retryReason ?? "http_timeout";
  }
  try {
    const response = await fetch(target.url, { method: "POST", headers, body });
    await response.arrayBuffer();
    return { transport: "webhook", status: response.status };
  } catch {
    return { transport: "webhook", status: "unreachable" };
  }
};

export const sendEnvelope = (
  state: FakeState,
  envelope: Envelope,
  now: number,
  retry: SocketRetry = {}
): Promise<FakeDelivery> => {
  const envelopeId = pushOverSocket(state.hub, envelope, retry);
  if (envelopeId !== undefined) {
    return Promise.resolve({ transport: "socket", envelopeId });
  }
  if (state.target === undefined) {
    return Promise.resolve({ transport: "none" });
  }
  return postToWebhook(state.target, envelope, now, retry);
};

export const emitEvent = async (
  state: FakeState,
  now: number,
  emitted: FakeEvent
) => {
  const envelope = buildEnvelope(state, now, emitted);
  state.harness.emitted.push(envelope);
  if (state.config.autoEvents) {
    await sendEnvelope(state, envelope, now);
  }
  return envelope;
};
