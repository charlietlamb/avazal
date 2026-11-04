import { type SlackState, slackCookieHeader, slackToken } from "./slack-state";

interface Frame {
  readonly channel?: string;
  readonly thread_ts?: string;
  readonly type?: string;
  readonly user?: string;
}

export interface SlackLiveClient {
  readonly close: () => void;
  readonly othersTyping: (channel: string) => boolean;
  readonly self: string;
  readonly typing: (channel: string) => void;
}

/* Node's WebSocket takes request headers; the DOM typings only know protocols. */
const NodeWebSocket = WebSocket as unknown as new (
  url: string,
  init: { readonly headers: Readonly<Record<string, string>> }
) => WebSocket;

export const openSlackLive = async (
  state: SlackState
): Promise<SlackLiveClient> => {
  const headers = {
    cookie: slackCookieHeader(state),
    origin: "https://app.slack.com",
    "user-agent": state.userAgent,
  };
  const token = await slackToken(state);
  const connect = (await (
    await fetch("https://app.slack.com/api/rtm.connect", {
      method: "POST",
      headers,
      body: new URLSearchParams({ token: token ?? "" }),
    })
  ).json()) as {
    readonly error?: string;
    readonly ok: boolean;
    readonly self?: { readonly id: string };
    readonly url?: string;
  };
  if (!(connect.ok && connect.url)) {
    throw new Error(`rtm.connect failed: ${connect.error}`);
  }
  const frames: Frame[] = [];
  const socket = new NodeWebSocket(connect.url, { headers });
  await new Promise<void>((ready, failed) => {
    socket.addEventListener("message", (event) => {
      const frame = JSON.parse(String(event.data)) as Frame;
      frames.push(frame);
      if (frame.type === "hello") {
        ready();
      }
    });
    socket.addEventListener("error", () => failed(new Error("socket error")));
  });
  let id = 0;
  return {
    self: connect.self?.id ?? "",
    typing: (channel) => {
      id += 1;
      socket.send(JSON.stringify({ id, type: "typing", channel }));
    },
    othersTyping: (channel) =>
      frames.some(
        (frame) =>
          frame.type === "user_typing" &&
          frame.user !== connect.self?.id &&
          frame.channel === channel
      ),
    close: () => socket.close(),
  };
};
