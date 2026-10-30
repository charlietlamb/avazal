import { ExternalId } from "@avazal/schema/chat-ids";
import type {
  ImportPlanConversation,
  MessageImportBatch,
} from "@avazal/schema/chat-message-import";
import { Effect, Layer, Option } from "effect";
import type { SlackConnection } from "./api";
import { ImportApi, ImportRejected } from "./import";
import { type SlackResponse, SlackTransport } from "./web-api";

const ok = (json: unknown): SlackResponse => ({
  ok: true,
  status: 200,
  json: { ok: true, ...(json as object) },
  retryAfterMs: null,
});

const slackError = (error: string): SlackResponse => ({
  ok: true,
  status: 200,
  json: { ok: false, error },
  retryAfterMs: null,
});

export const ts = (n: number) => `${1_800_000_000 + n}.000100`;

export interface FakeChannel {
  readonly direct?: boolean;
  readonly id: string;
  messages: string[];
  readonly unread?: boolean;
}

export interface FakeSlackOptions {
  readonly channels: readonly FakeChannel[];
  readonly memberId?: string;
  readonly rateLimitFirst?: number;
  readonly teamId?: string;
}

export const makeFakeSlack = (options: FakeSlackOptions) => {
  const teamId = options.teamId ?? "T1";
  const memberId = options.memberId ?? "U1";
  const channels = new Map(
    options.channels.map((channel) => [
      channel.id,
      { ...channel, messages: [...channel.messages].sort(newestFirst) },
    ])
  );
  const calls: { method: string; params: Record<string, string> }[] = [];
  let token = "xoxc-1";
  let rateLimited = options.rateLimitFirst ?? 0;

  const history = (params: Record<string, string>) => {
    const channel = channels.get(params.channel ?? "");
    if (!channel) {
      return slackError("channel_not_found");
    }
    const latest = params.latest
      ? Number(params.latest)
      : Number.POSITIVE_INFINITY;
    const oldest = params.oldest
      ? Number(params.oldest)
      : Number.NEGATIVE_INFINITY;
    const inRange = channel.messages.filter(
      (message) => Number(message) < latest && Number(message) > oldest
    );
    const offset = Number(params.cursor ?? 0);
    const limit = Number(params.limit);
    const page = inRange.slice(offset, offset + limit);
    const hasMore = offset + limit < inRange.length;
    return ok({
      messages: page.map((messageTs) => ({
        type: "message",
        ts: messageTs,
        user: memberId,
        text: `message ${messageTs}`,
      })),
      has_more: hasMore,
      response_metadata: { next_cursor: hasMore ? String(offset + limit) : "" },
    });
  };

  const respond = (method: string, params: Record<string, string>) => {
    if (rateLimited > 0 && method === "conversations.history") {
      rateLimited -= 1;
      return {
        ok: false,
        status: 429,
        json: null,
        retryAfterMs: 1,
      } satisfies SlackResponse;
    }
    if (params.token !== token) {
      return slackError("invalid_auth");
    }
    switch (method) {
      case "auth.test":
        return ok({ user_id: memberId, team_id: teamId });
      case "client.counts":
        return ok({
          channels: [...channels.values()].map((channel) => ({
            id: channel.id,
            latest: channel.messages[0],
            has_unreads: channel.unread === true,
          })),
        });
      case "conversations.history":
        return history(params);
      default:
        return slackError("unknown_method");
    }
  };

  const transport = Layer.succeed(
    SlackTransport,
    SlackTransport.of({
      post: (method, body) =>
        Effect.sync(() => {
          const params = Object.fromEntries(body);
          calls.push({ method, params });
          return respond(method, params);
        }),
      token: () => Effect.succeed(Option.some(token)),
      refresh: () => Effect.succeed(Option.some(token)),
    })
  );

  return {
    teamId,
    memberId,
    calls,
    transport,
    channel: (id: string) => channels.get(id),
    post: (id: string, messageTs: string) => {
      channels.get(id)?.messages.unshift(messageTs);
    },
    rotateToken: (next: string) => {
      token = next;
    },
  };
};

const newestFirst = (a: string, b: string) => Number(b) - Number(a);

interface ServerChannel {
  before: string | null;
  readonly direct: boolean;
  state: "fresh" | "partial" | "complete";
  readonly stored: Set<string>;
}

export const makeFakeServer = (options: {
  readonly channels: readonly {
    readonly id: string;
    readonly direct?: boolean;
  }[];
  readonly memberId?: string;
  readonly teamId?: string;
}) => {
  const memberId = options.memberId ?? "U1";
  const connection: SlackConnection = {
    workspaceId: "chws_1",
    teamId: options.teamId ?? "T1",
    memberId,
  };
  const channels = new Map<string, ServerChannel>(
    options.channels.map((channel) => [
      channel.id,
      {
        direct: channel.direct === true,
        state: "fresh",
        before: null,
        stored: new Set(),
      },
    ])
  );
  const batches: MessageImportBatch[] = [];

  const latest = (channel: ServerChannel) =>
    [...channel.stored].sort(newestFirst)[0] ?? null;

  const planOf = (
    id: string,
    channel: ServerChannel
  ): ImportPlanConversation => ({
    conversationId: ExternalId.make(id),
    direct: channel.direct,
    backfill: channel.state,
    before: channel.before === null ? null : ExternalId.make(channel.before),
    latest: Option.getOrNull(
      Option.map(Option.fromNullable(latest(channel)), ExternalId.make)
    ),
  });

  const store = (channel: ServerChannel, batch: MessageImportBatch) => {
    const tsList = batch.messages.map(
      (message) => (message as { ts: string }).ts
    );
    for (const messageTs of tsList) {
      channel.stored.add(messageTs);
    }
    const oldest = [...tsList].sort(newestFirst).at(-1) ?? null;
    const next = batch.backfill?.hasMore ? oldest : null;
    if (batch.backfill) {
      channel.before = next;
      channel.state = next === null ? "complete" : "partial";
    }
    return {
      applied: tsList.length,
      skipped: 0,
      next: next === null ? null : ExternalId.make(next),
    };
  };

  const layer = Layer.succeed(
    ImportApi,
    ImportApi.of({
      connections: Effect.succeed([connection]),
      plan: () =>
        Effect.succeed({
          memberId: ExternalId.make(memberId),
          conversations: [...channels].map(([id, channel]) =>
            planOf(id, channel)
          ),
        }),
      importBatch: (_workspaceId, batch) => {
        const channel = channels.get(batch.conversationId);
        if (!channel) {
          return Effect.fail(new ImportRejected());
        }
        batches.push(batch);
        return Effect.succeed(store(channel, batch));
      },
    })
  );

  return {
    connection,
    batches,
    layer,
    stored: (id: string) => channels.get(id)?.stored ?? new Set<string>(),
  };
};
