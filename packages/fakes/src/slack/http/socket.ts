import type { ServerWebSocket, WebSocketHandler } from "bun";

export interface SocketData {
  readonly ticket: string;
}

export interface SocketHub {
  readonly acks: string[];
  envelopes: number;
  readonly replies: Map<string, (payload: unknown) => void>;
  readonly sockets: Set<ServerWebSocket<SocketData>>;
  readonly tickets: Set<string>;
}

export interface SocketRetry {
  readonly retryNum?: number;
  readonly retryReason?: string;
}

const CLOSE_AFTER_DISCONNECT_MS = 10;

export const makeSocketHub = (): SocketHub => ({
  acks: [],
  envelopes: 0,
  replies: new Map(),
  sockets: new Set(),
  tickets: new Set(),
});

const envelopeIdOf = (sequence: number) =>
  `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;

interface Ack {
  readonly envelopeId: string;
  readonly payload: unknown;
}

const ackOf = (message: string | Buffer): Ack | undefined => {
  try {
    const parsed: unknown = JSON.parse(String(message));
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "envelope_id" in parsed &&
      typeof parsed.envelope_id === "string"
    ) {
      return {
        envelopeId: parsed.envelope_id,
        payload: "payload" in parsed ? parsed.payload : undefined,
      };
    }
  } catch {
    return;
  }
  return;
};

export const socketHandlers = (
  hub: SocketHub,
  appId: string
): WebSocketHandler<SocketData> => ({
  data: { ticket: "" },
  open: (socket) => {
    hub.sockets.add(socket);
    socket.send(
      JSON.stringify({
        type: "hello",
        num_connections: hub.sockets.size,
        debug_info: {
          host: "slack-fake",
          build_number: 1,
          approximate_connection_time: 18_060,
        },
        connection_info: { app_id: appId },
      })
    );
  },
  message: (_socket, message) => {
    const ack = ackOf(message);
    if (ack !== undefined) {
      hub.acks.push(ack.envelopeId);
      hub.replies.get(ack.envelopeId)?.(ack.payload);
      hub.replies.delete(ack.envelopeId);
    }
  },
  close: (socket) => {
    hub.sockets.delete(socket);
  },
});

export const pushOverSocket = (
  hub: SocketHub,
  payload: unknown,
  retry: SocketRetry,
  type: "events_api" | "interactive" = "events_api"
) => {
  const [socket] = hub.sockets;
  if (socket === undefined) {
    return;
  }
  hub.envelopes += 1;
  const envelopeId = envelopeIdOf(hub.envelopes);
  socket.send(
    JSON.stringify({
      type,
      envelope_id: envelopeId,
      payload,
      accepts_response_payload: type === "interactive",
      retry_attempt: retry.retryNum ?? 0,
      retry_reason: retry.retryReason ?? "",
    })
  );
  return envelopeId;
};

export const disconnectSockets = (hub: SocketHub) => {
  for (const socket of hub.sockets) {
    socket.send(
      JSON.stringify({
        type: "disconnect",
        reason: "refresh_requested",
        debug_info: { host: "slack-fake" },
      })
    );
    setTimeout(
      () => socket.close(1000, "refresh_requested"),
      CLOSE_AFTER_DISCONNECT_MS
    );
  }
  hub.sockets.clear();
};
