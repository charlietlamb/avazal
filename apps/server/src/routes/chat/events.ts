import { ChatEvents } from "@avazal/chat/chat-events";
import { type ChatHintSignal, ChatHints } from "@avazal/chat/chat-hints";
import { ChatReads } from "@avazal/chat/chat-reads";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { CurrentSession } from "@avazal/schema/mail";
import { Effect, Match, Stream } from "effect";
import {
  type HintFormat,
  hintStream,
  sessionCheck,
  sseResponse,
} from "../../http/hint-stream";
import { found } from "./found";

const key = Match.typeTags<ChatHintSignal>()({
  Changed: ({ workspaceId }) => `Changed:${workspaceId}`,
  Resync: () => "Resync",
});

const line = Match.typeTags<ChatHintSignal>()({
  Changed: ({ workspaceId, seq }) =>
    `data: ${JSON.stringify({ workspaceId, seq })}`,
  Resync: () => "event: resync\ndata: {}",
});

export const chatEventStream = (
  signals: Stream.Stream<ChatHintSignal>,
  visible: (workspaceId: ChatWorkspaceId) => Effect.Effect<boolean>,
  sessionValid: Effect.Effect<boolean>
) => {
  const format: HintFormat<ChatHintSignal> = {
    key,
    line,
    visible: (signal) =>
      signal._tag === "Changed"
        ? visible(signal.workspaceId)
        : Effect.succeed(true),
  };
  return hintStream(signals, format, sessionValid);
};

export const streamChatEvents = () =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    const hints = yield* ChatHints;
    const reads = yield* ChatReads;
    const sessionValid = yield* sessionCheck(session.userId);
    const visible = (workspaceId: ChatWorkspaceId) =>
      Effect.map(reads.workspaces(session), (connections) =>
        connections.some(
          (connection) =>
            connection.workspace.id === workspaceId &&
            connection.account.status === "active"
        )
      );
    const body = Stream.unwrapScoped(
      Effect.map(hints.subscribe(session.organizationId), (signals) =>
        chatEventStream(signals, visible, sessionValid)
      )
    );
    return sseResponse(body);
  }).pipe(Effect.withSpan("ChatEventsApi.stream"));

interface ListRequest {
  readonly urlParams: {
    readonly after: number;
    readonly workspaceId: ChatWorkspaceId;
  };
}

export const listChatEvents = ({ urlParams }: ListRequest) =>
  Effect.gen(function* () {
    const events = yield* found(
      (yield* ChatEvents).list(
        yield* CurrentSession,
        urlParams.workspaceId,
        urlParams.after
      )
    );
    return { events };
  }).pipe(
    Effect.withSpan("ChatEventsApi.list"),
    Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
  );
