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
  | ({
      readonly transport: "webhook";
      readonly traceId: string;
      readonly sentAt: number;
    } & (
      | { readonly status: number; readonly ackAt: number }
      | { readonly status: "unreachable" }
    ))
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
  const traceId = crypto.randomUUID().replaceAll("-", "");
  const spanId = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  const headers: Record<string, string> = {
    traceparent: `00-${traceId}-${spanId}-01`,
    "content-type": "application/json",
    "x-slack-request-timestamp": timestamp,
    "x-slack-signature": signBody(target.signingSecret, timestamp, body),
  };
  if (retry.retryNum !== undefined) {
    headers["x-slack-retry-num"] = String(retry.retryNum);
    headers["x-slack-retry-reason"] = retry.retryReason ?? "http_timeout";
  }
  const attempt = {
    transport: "webhook" as const,
    traceId,
    sentAt: performance.timeOrigin + performance.now(),
  };
  try {
    const response = await fetch(target.url, { method: "POST", headers, body });
    await response.arrayBuffer();
    return {
      ...attempt,
      status: response.status,
      ackAt: performance.timeOrigin + performance.now(),
    };
  } catch {
    return { ...attempt, status: "unreachable" };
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

export const emitEventWithDelivery = async (
  state: FakeState,
  now: number,
  emitted: FakeEvent
) => {
  const envelope = buildEnvelope(state, now, emitted);
  state.harness.emitted.push(envelope);
  const delivery = state.config.autoEvents
    ? await deliverChaotically(state, envelope, now)
    : undefined;
  return { envelope, delivery };
};

export const emitEvent = async (
  state: FakeState,
  now: number,
  emitted: FakeEvent
) => (await emitEventWithDelivery(state, now, emitted)).envelope;

const DUPLICATE_RETRY: SocketRetry = {
  retryNum: 1,
  retryReason: "http_timeout",
};

const deliverChaotically = (
  state: FakeState,
  envelope: Envelope,
  now: number
) => {
  const { chaos, emitted } = state.harness;
  const fate = eventFate(chaos);
  const stale = fate.replay ? pickEarlier(chaos, emitted) : undefined;
  const send = async () => {
    const delivery =
      fate.copies > 0 ? await sendEnvelope(state, envelope, now) : undefined;
    if (fate.copies > 1) {
      await sendEnvelope(state, envelope, now, DUPLICATE_RETRY);
    }
    if (stale !== undefined) {
      await sendEnvelope(state, stale, now);
    }
    return delivery;
  };
  if (fate.delayMs > 0) {
    setTimeout(send, fate.delayMs);
    return Promise.resolve(undefined);
  }
  return send();
};
