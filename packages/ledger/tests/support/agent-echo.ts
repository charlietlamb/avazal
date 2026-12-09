import { Effect, Layer } from "effect";
import { AgentTurn, AgentTurnFailed } from "../../src/agent/agent-turn";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";

interface EchoedEvent {
  readonly channels?: readonly string[];
  readonly event?: string;
  readonly items?: readonly { readonly said?: string }[];
  readonly slack?: { readonly text?: string };
}

const EVENT = /<event>\n([\s\S]*)\n<\/event>/;
const KEY = /"(LINK\d+)"/g;

export const echo = { down: false, turns: [] as string[] };

const eventOf = (message: string): EchoedEvent =>
  JSON.parse(EVENT.exec(message)?.[1] ?? "{}");

const echoed = (message: string) => {
  const { event, items = [], slack } = eventOf(message);
  const words = [event, slack?.text, ...items.map(({ said }) => said)]
    .filter((word) => word !== undefined && word !== "")
    .join(" · ")
    .replaceAll("\n", " ");
  const links = [...message.matchAll(KEY)].map(
    ([, key]) => `<${key}|${key?.toLowerCase()}>`
  );
  return [words, ...links].join(" ");
};

const POSTING = /<instruction>\nTell #/;

export const echoReply = (message: string) => {
  const { channels = [] } = eventOf(message);
  return {
    text: echoed(message),
    inputTokens: 100,
    outputTokens: 10,
    ...(POSTING.test(message) && channels.length > 0
      ? { postIn: channels }
      : {}),
  };
};

export const AgentEcho = Layer.merge(
  Layer.succeed(AgentTurn, {
    run: (_, message) => {
      echo.turns.push(message);
      return echo.down
        ? Effect.fail(new AgentTurnFailed({ reason: "down" }))
        : Effect.succeed(echoReply(message));
    },
  }),
  JevMeterLive
);
