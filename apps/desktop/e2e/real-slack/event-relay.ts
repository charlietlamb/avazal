import { signBody } from "@avazal/slack/auth/signature";
import { type SlackState, slackCookieHeader, slackToken } from "./slack-state";

const RELAYED: ReadonlySet<string> = new Set([
  "message",
  "reaction_added",
  "reaction_removed",
  "user_change",
]);

interface SlackNotification {
  readonly channel: string;
  readonly thread: string | null;
  readonly ts: string;
}

type Frame = Record<string, unknown> & { readonly type?: string };

/* The Events API never delivers private replies; only the RTM socket sees them. */
const isEphemeral = (frame: Frame): boolean =>
  frame.is_ephemeral === true ||
  (typeof frame.message === "object" &&
    frame.message !== null &&
    isEphemeral(frame.message as Frame));

const NodeWebSocket = WebSocket as unknown as new (
  url: string,
  init: { readonly headers: Readonly<Record<string, string>> }
) => WebSocket;

export const relaySlackEvents = async (options: {
  readonly memberId: string;
  readonly signingSecret: string;
  readonly state: SlackState;
  readonly teamId: string;
  readonly webhookUrl: string;
}) => {
  const headers = {
    cookie: slackCookieHeader(options.state),
    "user-agent": options.state.userAgent,
    origin: "https://app.slack.com",
  };
  const connect = (await (
    await fetch("https://slack.com/api/rtm.connect", {
      method: "POST",
      headers,
      body: new URLSearchParams({
        token: (await slackToken(options.state)) ?? "",
      }),
    })
  ).json()) as { readonly ok: boolean; readonly url?: string };
  if (!(connect.ok && connect.url)) {
    throw new Error("rtm.connect failed for the parity session");
  }
  const socket = new NodeWebSocket(connect.url, { headers });
  const notified: SlackNotification[] = [];
  const pending: Promise<unknown>[] = [];
  const arrived = new Map<string, number>();
  let sequence = 0;

  const forward = (event: Frame) => {
    sequence += 1;
    const body = JSON.stringify({
      type: "event_callback",
      team_id: options.teamId,
      event_id: `EvRELAY${Date.now()}${sequence}`,
      event_time: Math.floor(Date.now() / 1000),
      authorizations: [
        { team_id: options.teamId, user_id: options.memberId, is_bot: false },
      ],
      event,
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    pending.push(
      fetch(options.webhookUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-slack-request-timestamp": timestamp,
          "x-slack-signature": signBody(options.signingSecret, timestamp, body),
        },
        body,
      }).then((response) => {
        if (!response.ok) {
          throw new Error(`relay rejected with ${response.status}`);
        }
      })
    );
  };

  socket.addEventListener("message", (message) => {
    const frame = JSON.parse(String(message.data)) as Frame;
    if (frame.type === "desktop_notification") {
      notified.push({
        channel: String(frame.channel),
        thread: typeof frame.thread_ts === "string" ? frame.thread_ts : null,
        ts: String(frame.ts),
      });
    }
    if (RELAYED.has(frame.type ?? "") && !isEphemeral(frame)) {
      if (typeof frame.ts === "string") {
        arrived.set(frame.ts, Date.now());
      }
      forward(frame);
    }
  });
  await new Promise((open) =>
    socket.addEventListener("open", open, { once: true })
  );

  return {
    arrivedAt: (ts: string) => arrived.get(ts),
    notified: () => [...notified],
    settled: () => Promise.all(pending),
    close: () => socket.close(),
  };
};
