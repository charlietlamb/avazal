import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import type { EventCallback } from "@avazal/slack/schemas/events/events";
import { eventFate, pickEarlier } from "../chaos/chaos";
import type { DeliveryTarget, FakeState } from "../fake-state";
import type { FakeEvent } from "../messages/messages";
import { nextSequence } from "../workspace/workspace-state";
import { pushOverSocket, type SocketRetry } from "./socket";

type EventCallbackJson = typeof EventCallback.Encoded;

type Authorization = NonNullable<
  EventCallbackJson["authorizations"]
>[number] & {
  readonly enterprise_id: null;
  readonly is_bot: boolean;
  readonly is_enterprise_install: false;
  readonly team_id: string;
};

export interface Envelope extends EventCallbackJson {
  readonly api_app_id: string;
  readonly authorizations: readonly Authorization[];
  readonly event: FakeEvent["event"];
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
      is_bot: emitted.bot === true,
      is_enterprise_install: false,
    })),
    is_ext_shared_channel: false,
    event_context: `4-fake-${sequence}`,
  };
};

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
    "x-slack-signature": signBody(target.signingSecret, timestamp, body),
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
    await deliverChaotically(state, envelope, now);
  }
  return envelope;
};

const DUPLICATE_RETRY: SocketRetry = {
  retryNum: 1,
  retryReason: "http_timeout",
};

const deliverChaotically = async (
  state: FakeState,
  envelope: Envelope,
  now: number
) => {
  const { chaos, emitted } = state.harness;
  const fate = eventFate(chaos);
  const stale = fate.replay ? pickEarlier(chaos, emitted) : undefined;
  const send = async () => {
    if (fate.copies > 0) {
      await sendEnvelope(state, envelope, now);
    }
    if (fate.copies > 1) {
      await sendEnvelope(state, envelope, now, DUPLICATE_RETRY);
    }
    if (stale !== undefined) {
      await sendEnvelope(state, stale, now);
    }
  };
  if (fate.delayMs > 0) {
    setTimeout(send, fate.delayMs);
    return;
  }
  await send();
};
