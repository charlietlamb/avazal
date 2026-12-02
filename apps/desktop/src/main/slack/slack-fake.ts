import {
  DISPOSABLE_SLACK_LIST,
  type SlackOAuthCheck,
} from "@avazal/schema/api/chat/slack-column-checks";
import type {
  SlackAgentStatusSeen,
  SlackReadMarked,
  SlackTypingSeen,
} from "@avazal/schema/chat/api/realtime";
import type { SlackConnectionRef } from "@avazal/schema/chat/connections/connection-ref";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type {
  ImportBackfill,
  ImportPlanConversation,
  MessageImportBatch,
} from "@avazal/schema/chat/messages/import";
import type { SlackDraftsSnapshot } from "@avazal/schema/chat/messages/slack-drafts";
import type { SlackSavedSnapshot } from "@avazal/schema/chat/messages/slack-saved";
import type {
  FollowedThreadKey,
  FollowedThreadsSnapshot,
} from "@avazal/schema/chat/sidebar/followed-threads";
import type { SlackSidebarSnapshot } from "@avazal/schema/chat/sidebar/sections";
import { Effect, Layer, Option, Schema, Stream } from "effect";
import { SlackImport } from "./import/import";
import { ImportApi } from "./import/import-api";
import {
  type ImportApiError,
  ImportApiFailed,
  ImportRejected,
} from "./import/import-api-errors";
import { type FakeList, makeFakeLists } from "./slack-fake-lists";
import {
  type FakeWorkspace,
  type Method,
  ok,
  slackError,
  workspaceMethods,
} from "./slack-fake-workspace";
import {
  type SlackResponse,
  SlackTransport,
} from "./transport/slack-transport";

export const ts = (n: number) => `${1_800_000_000 + n}.000100`;

export interface FakeChannel {
  readonly direct?: boolean;
  readonly id: string;
  messages: string[];
  readonly threads?: Readonly<Record<string, readonly string[]>>;
  readonly unread?: boolean;
}

export interface FakeSaved {
  archived: boolean;
  readonly channel: string;
  completedAt: number;
  readonly createdAt: number;
  due: number;
  readonly ts: string;
  readonly type?: string;
}

export interface FakeDraft {
  blocks: readonly unknown[];
  readonly channel: string;
  deleted: boolean;
  readonly files?: readonly string[];
  readonly id: string;
  readonly scheduled?: number;
  readonly thread?: string;
  updated: number;
}

export type PostOutcome = "posted" | "response_lost" | "refused";

export interface FakeSlackOptions {
  readonly channels: readonly FakeChannel[];
  readonly drafts?: readonly FakeDraft[];
  readonly enterpriseId?: string;
  readonly followed?: readonly {
    readonly channel: string;
    readonly root: string;
  }[];
  readonly lists?: readonly FakeList[];
  readonly memberId?: string;
  readonly postOutcomes?: readonly PostOutcome[];
  readonly prefs?: Readonly<Record<string, unknown>>;
  readonly rateLimitFirst?: number;
  readonly saved?: readonly FakeSaved[];
  readonly sections?: readonly Readonly<Record<string, unknown>>[];
  readonly signedOut?: boolean;
  readonly stars?: readonly string[];
  readonly teamId?: string;
  readonly timeZone?: string;
  readonly users?: readonly Readonly<Record<string, unknown>>[];
  readonly workspace?: FakeWorkspace;
}

const decodeDestinations = Schema.decodeUnknownSync(
  Schema.parseJson(
    Schema.Array(
      Schema.Struct({
        channel_id: Schema.String,
        thread_ts: Schema.optional(Schema.String),
      })
    )
  )
);
const decodeBlocks = Schema.decodeUnknownSync(
  Schema.parseJson(Schema.Array(Schema.Unknown))
);
const decodePrefs = Schema.decodeUnknownSync(
  Schema.parseJson(Schema.Array(Schema.Struct({ value: Schema.String })))
);

const SLACK_ZONES: ReadonlySet<string> = new Set(
  Intl.supportedValuesOf("timeZone")
);

const asMessages = (tsList: readonly string[], user: string, thread?: string) =>
  tsList.map((messageTs) => ({
    type: "message",
    ts: messageTs,
    user,
    text: `message ${messageTs}`,
    ...(thread === undefined ? {} : { thread_ts: thread }),
  }));

const paged = (all: readonly string[], params: Record<string, string>) => {
  const offset = Number(params.cursor ?? 0);
  const limit = Number(params.limit);
  const hasMore = offset + limit < all.length;
  return {
    page: all.slice(offset, offset + limit),
    hasMore,
    cursor: hasMore ? String(offset + limit) : "",
  };
};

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
  const workspace = workspaceMethods(options.workspace ?? {});
  const lists = makeFakeLists(options.lists ?? []);
  const token = "xoxc-1";
  let rateLimited = options.rateLimitFirst ?? 0;
  const outcomes = [...(options.postOutcomes ?? [])];
  const posts: Record<string, string>[] = [];
  const muted = new Set<string>();
  const zone = { tz: options.timeZone ?? "Europe/London", automatic: true };
  const subscribed = new Set<string>();
  const archivedRecords = new Set<string>();
  const saved = new Map(
    (options.saved ?? []).map((item) => [
      `${item.channel}:${item.ts}`,
      { ...item },
    ])
  );
  const drafts = new Map(
    (options.drafts ?? []).map((draft) => [draft.id, { ...draft }])
  );
  let draftClock = 1_800_000_000;
  let nextDraft = drafts.size;
  const draftWire = (draft: FakeDraft) => ({
    id: draft.id,
    last_updated_ts: `${draft.updated}.000000`,
    blocks: draft.blocks,
    file_ids: draft.files ?? [],
    destinations: [
      draft.thread === undefined
        ? { channel_id: draft.channel }
        : {
            channel_id: draft.channel,
            thread_ts: draft.thread,
            broadcast: false,
          },
    ],
    is_deleted: draft.deleted,
    is_sent: false,
    date_scheduled: draft.scheduled ?? 0,
  });
  const liveDraftAt = (channel: string, thread: string | undefined) =>
    [...drafts.values()].find(
      (draft) =>
        !draft.deleted &&
        (draft.scheduled ?? 0) === 0 &&
        draft.channel === channel &&
        draft.thread === thread
    );
  /* Mirrors Slack as probed: one draft per destination, millisecond conflict stamps, tombstones stay listed. */
  const draftCreate = (params: Record<string, string>) => {
    const [destination] = decodeDestinations(params.destinations ?? "[]");
    if (destination === undefined || !channels.has(destination.channel_id)) {
      return slackError("invalid_channel");
    }
    if (liveDraftAt(destination.channel_id, destination.thread_ts)) {
      return slackError("attached_draft_exists");
    }
    nextDraft += 1;
    draftClock += 1;
    const draft: FakeDraft = {
      id: `Dr${nextDraft}`,
      channel: destination.channel_id,
      ...(destination.thread_ts === undefined
        ? {}
        : { thread: destination.thread_ts }),
      blocks: decodeBlocks(params.blocks ?? "[]"),
      deleted: false,
      updated: draftClock,
    };
    drafts.set(draft.id, draft);
    return ok({ draft: draftWire(draft) });
  };
  const draftTouch = (params: Record<string, string>, invalid: string) => {
    const draft = drafts.get(params.draft_id ?? "");
    if (params.client_last_updated_ts === undefined) {
      return { error: slackError("invalid_arguments") };
    }
    if (draft === undefined || draft.deleted) {
      return { error: slackError(invalid) };
    }
    if (Number(params.client_last_updated_ts) < draft.updated * 1000) {
      return { error: slackError("draft_has_conflict") };
    }
    draftClock += 1;
    draft.updated = draftClock;
    return { draft };
  };
  const draftUpdate = (params: Record<string, string>) => {
    const { draft, error } = draftTouch(params, "draft_update_invalid");
    if (draft === undefined) {
      return error;
    }
    draft.blocks = decodeBlocks(params.blocks ?? "[]");
    return ok({ draft: draftWire(draft) });
  };
  const draftDelete = (params: Record<string, string>) => {
    const { draft, error } = draftTouch(params, "draft_delete_invalid");
    if (draft === undefined) {
      return error;
    }
    draft.deleted = true;
    return ok({});
  };

  const threadOf = (params: Record<string, string>) =>
    channels.get(params.channel ?? "")?.threads?.[params.thread_ts ?? ""];

  const setNotifications = (params: Record<string, string>) => {
    const [pref] = decodePrefs(params.prefs ?? "[]");
    for (const id of (params.channel_ids ?? "").split(",")) {
      if (pref?.value === "true") {
        muted.add(id);
      } else {
        muted.delete(id);
      }
    }
    return ok({
      all_notifications_prefs: {
        channels: Object.fromEntries(
          [...channels.keys()].map((id) => [id, { muted: muted.has(id) }])
        ),
      },
    });
  };

  const setPref = (params: Record<string, string>) => {
    const value = params.value ?? "";
    if (params.name === "set_tz_automatically") {
      zone.automatic = value === "true";
    }
    if (params.name === "tz" && SLACK_ZONES.has(value)) {
      zone.tz = value;
    }
    return ok({});
  };

  /* Like Slack, a follow on a message without replies succeeds but is dropped. */
  const subscribe = (params: Record<string, string>, on: boolean) => {
    const key = `${params.channel}:${params.thread_ts}`;
    if (on && (threadOf(params)?.length ?? 0) > 0) {
      subscribed.add(key);
    } else if (!on) {
      subscribed.delete(key);
    }
    return ok({});
  };

  const savedStateOf = (item: FakeSaved) => {
    if (item.archived) {
      return "archived";
    }
    return item.completedAt > 0 ? "completed" : "in_progress";
  };
  /* Mirrors Slack as probed: archived sits on top of completed, and archive sets date_due to 1. */
  const savedWire = (item: FakeSaved) => ({
    item_id: item.channel,
    item_type: item.type ?? "message",
    ts: item.ts,
    state: savedStateOf(item),
    is_archived: item.archived,
    date_due: item.due,
    date_created: item.createdAt,
    date_completed: item.completedAt,
  });
  const savedKey = (params: Record<string, string>) =>
    `${params.item_id}:${params.ts}`;
  const savedAdd = (params: Record<string, string>) => {
    if (!channels.has(params.item_id ?? "")) {
      return slackError("channel_not_found");
    }
    const key = savedKey(params);
    const item = saved.get(key) ?? {
      channel: params.item_id ?? "",
      ts: params.ts ?? "",
      archived: false,
      completedAt: 0,
      createdAt: 1_800_000_000,
      due: 0,
    };
    saved.set(key, item);
    return ok({ item: savedWire(item) });
  };
  const savedUpdate = (params: Record<string, string>) => {
    const item = saved.get(savedKey(params));
    if (item === undefined) {
      return slackError("saved_not_found");
    }
    switch (params.mark) {
      case "archived":
        item.archived = true;
        item.due = 1;
        break;
      case "unarchived":
        item.archived = false;
        item.due = 0;
        break;
      case "completed":
        item.completedAt = 1_800_000_100;
        break;
      case "uncompleted":
        item.completedAt = 0;
        break;
      case undefined:
        break;
      default:
        return slackError("invalid_arguments");
    }
    if (params.date_due !== undefined) {
      item.due = Number(params.date_due);
    }
    return ok({ item: savedWire(item) });
  };
  const savedList = (params: Record<string, string>) => {
    const inFilter = (item: FakeSaved) => {
      switch (params.filter) {
        case "completed":
          return item.completedAt > 0;
        case "archived":
          return item.archived && item.completedAt === 0;
        default:
          return !item.archived && item.completedAt === 0;
      }
    };
    const keys = [...saved.keys()].filter((key) => {
      const item = saved.get(key);
      return item !== undefined && inFilter(item);
    });
    const { page, cursor } = paged(keys, params);
    return ok({
      saved_items: page.flatMap((key) => {
        const item = saved.get(key);
        return item === undefined ? [] : [savedWire(item)];
      }),
      response_metadata: { next_cursor: cursor },
    });
  };

  const postMessage = (params: Record<string, string>): SlackResponse => {
    const outcome = outcomes.shift() ?? "posted";
    if (outcome === "refused") {
      return slackError("not_in_channel");
    }
    const earlier = posts.findIndex(
      (post) => post.client_msg_id === params.client_msg_id
    );
    const index = earlier === -1 ? posts.push(params) - 1 : earlier;
    if (outcome === "response_lost") {
      return { ok: false, status: 0, json: null, retryAfterMs: null };
    }
    return ok({
      channel: params.channel,
      ts: ts(900 + index),
      message: { type: "message", ts: ts(900 + index), user: memberId },
    });
  };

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
    const { page, hasMore, cursor } = paged(inRange, params);
    return ok({
      messages: asMessages(page, memberId),
      has_more: hasMore,
      response_metadata: { next_cursor: cursor },
    });
  };

  const replies = (params: Record<string, string>) => {
    const root = params.ts ?? "";
    const thread = channels.get(params.channel ?? "")?.threads?.[root];
    if (thread === undefined) {
      return slackError("thread_not_found");
    }
    const { page, hasMore, cursor } = paged([root, ...thread], params);
    const subscription =
      thread.length > 0
        ? { subscribed: subscribed.has(`${params.channel}:${root}`) }
        : {};
    return ok({
      messages: asMessages(page, memberId, root).map((message) =>
        message.ts === root ? { ...message, ...subscription } : message
      ),
      has_more: hasMore,
      response_metadata: { next_cursor: cursor },
    });
  };

  const methods: Readonly<Record<string, Method>> = {
    "auth.test": () =>
      ok({
        user_id: memberId,
        team_id: teamId,
        ...(options.enterpriseId === undefined
          ? {}
          : { enterprise_id: options.enterpriseId }),
      }),
    "rtm.connect": () =>
      ok({ url: "wss://slack.test/live", self: { id: memberId } }),
    "client.counts": () =>
      ok({
        channels: [...channels.values()].map((channel) => ({
          id: channel.id,
          latest: channel.messages[0] ?? "0000000000.000000",
          has_unreads: channel.unread === true,
        })),
      }),
    "chat.postMessage": (params) => postMessage(params),
    "conversations.history": (params) => history(params),
    "conversations.replies": (params) => replies(params),
    "lists.records.archive": ({ list_id, ids, restore }) => {
      if (!(list_id && ids)) {
        return slackError("invalid_arguments");
      }
      for (const key of ids.split(",").map((id) => `${list_id}:${id}`)) {
        if (restore === "true") {
          archivedRecords.delete(key);
        } else {
          archivedRecords.add(key);
        }
      }
      return ok({});
    },
    "slackLists.items.list": (params) =>
      ok({
        items:
          params.archived === "true"
            ? [...archivedRecords]
                .filter((key) => key.startsWith(`${params.list_id}:`))
                .map((key) => ({ id: key.slice(key.indexOf(":") + 1) }))
            : lists.rows(params.list_id).map((id) => ({ id })),
      }),
    "lists.views.create": () => ok({ id: "View0NEW" }),
    "lists.views.update": (params) =>
      params.id?.startsWith("View") === true
        ? ok({})
        : slackError("invalid_view"),
    "users.prefs.get": (params) => {
      if (params.prefs === "set_tz_automatically") {
        return ok({ prefs: { set_tz_automatically: zone.automatic } });
      }
      return options.prefs === undefined
        ? slackError("unknown_method")
        : ok({ prefs: options.prefs });
    },
    "users.prefs.set": (params) => setPref(params),
    "users.info": (params) =>
      params.user === memberId
        ? ok({ user: { id: memberId, tz: zone.tz } })
        : slackError("user_not_found"),
    "users.list": () => ok({ members: options.users ?? [] }),
    "stars.list": () =>
      ok({
        items: (options.stars ?? []).map((channel) => ({
          type: "channel",
          channel,
        })),
      }),
    "users.channelSections.list": () =>
      ok({
        channel_sections: options.sections ?? [],
        last_updated: 1_800_000_000,
      }),
    "users.prefs.setNotifications": (params) => setNotifications(params),
    "subscriptions.thread.add": (params) => subscribe(params, true),
    "subscriptions.thread.remove": (params) => subscribe(params, false),
    "saved.add": (params) => savedAdd(params),
    "saved.update": (params) => savedUpdate(params),
    "saved.delete": (params) => {
      saved.delete(savedKey(params));
      return ok({});
    },
    "saved.list": (params) => savedList(params),
    "drafts.list": () =>
      ok({
        drafts: [...drafts.values()].map(draftWire),
        files: [],
        has_more: false,
      }),
    "drafts.create": (params) => draftCreate(params),
    "drafts.update": (params) => draftUpdate(params),
    "drafts.delete": (params) => draftDelete(params),
    "subscriptions.thread.getTimestamps": () =>
      ok({
        subscriptions: (options.followed ?? []).map((thread) => ({
          channel_id: thread.channel,
          timestamp: thread.root,
        })),
      }),
    ...workspace,
    ...lists.methods,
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
    return methods[method]?.(params) ?? slackError("unknown_method");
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
      token: () =>
        Effect.succeed(options.signedOut ? Option.none() : Option.some(token)),
      refresh: () =>
        Effect.succeed(options.signedOut ? Option.none() : Option.some(token)),
    })
  );

  return {
    teamId,
    memberId,
    calls,
    posts,
    muted,
    zone,
    subscribed,
    saved,
    drafts,
    listColumns: lists.columns,
    editDraftElsewhere: (id: string, blocks: readonly unknown[]) => {
      const draft = drafts.get(id);
      if (draft !== undefined) {
        draftClock += 1;
        draft.updated = draftClock;
        draft.blocks = blocks;
      }
    },
    transport,
    channel: (id: string) => channels.get(id),
    post: (id: string, messageTs: string) => {
      channels.get(id)?.messages.unshift(messageTs);
    },
  };
};

const OAUTH_CHECKS: readonly SlackOAuthCheck[] = [
  {
    check: 4,
    method: "slackLists.items.update",
    args: ["list_id", "cells"],
    ok: false,
    error: "unknown_column",
  },
  {
    check: 6,
    method: "lists.columns.create",
    args: ["list_id", "view_id", "name", "type", "options"],
    ok: false,
    error: "not_allowed_token_type",
  },
];

const newestFirst = (a: string, b: string) => Number(b) - Number(a);

interface ServerChannel {
  before: string | null;
  readonly direct: boolean;
  state: ImportBackfill;
  readonly stored: Set<string>;
}

export const makeFakeServer = (options: {
  readonly channels: readonly {
    readonly id: string;
    readonly direct?: boolean;
  }[];
  readonly behind?: readonly FollowedThreadKey[];
  readonly claimed?: readonly string[];
  readonly columnChecks?: Effect.Effect<
    readonly SlackOAuthCheck[],
    ImportApiError
  >;
  readonly memberId?: string;
  readonly partial?: Readonly<Record<string, readonly string[]>>;
  readonly teamId?: string;
}) => {
  const memberId = options.memberId ?? "U1";
  const connection: SlackConnectionRef = {
    workspaceId: ChatWorkspaceId.make("chws_1"),
    teamId: ExternalId.make(options.teamId ?? "T1"),
    memberId: ExternalId.make(memberId),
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
  const columnChecks: { workspaceId: string; listId: string }[] = [];
  let connectionReads = 0;
  for (const [id, stored] of Object.entries(options.partial ?? {})) {
    const channel = channels.get(id);
    if (channel) {
      for (const messageTs of stored) {
        channel.stored.add(messageTs);
      }
      channel.state = "partial";
      channel.before = [...stored].sort(newestFirst).at(-1) ?? null;
    }
  }
  for (const id of options.claimed ?? []) {
    const channel = channels.get(id);
    if (channel) {
      channel.state = "claimed";
    }
  }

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

  const agentStatusSeen: (typeof SlackAgentStatusSeen.Encoded)[] = [];
  const typingSeen: (typeof SlackTypingSeen.Encoded)[] = [];
  const readMarked: (typeof SlackReadMarked.Encoded)[] = [];
  const threadSnapshots: (typeof FollowedThreadsSnapshot.Encoded)[] = [];
  const sidebarSnapshots: (typeof SlackSidebarSnapshot.Encoded)[] = [];
  const savedSnapshots: SlackSavedSnapshot[] = [];
  const draftSnapshots: SlackDraftsSnapshot[] = [];
  const layer = Layer.succeed(
    ImportApi,
    ImportApi.of({
      connections: Effect.sync(() => {
        connectionReads += 1;
        return [connection];
      }),
      columnChecks: (workspaceId, listId) => {
        columnChecks.push({ workspaceId, listId });
        return listId === DISPOSABLE_SLACK_LIST
          ? (options.columnChecks ?? Effect.succeed(OAUTH_CHECKS))
          : Effect.fail(
              new ImportApiFailed({
                path: "dev/slack-column-checks",
                status: 403,
              })
            );
      },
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
      importSidebar: (_workspaceId, snapshot) => {
        sidebarSnapshots.push(snapshot);
        return Effect.succeed({
          seeded: true,
          sections: snapshot.sections.length,
          placed: 0,
          skipped: 0,
        });
      },
      agentStatusSeen: (seen) =>
        Effect.sync(() => {
          agentStatusSeen.push(seen);
        }),
      importSaved: (_workspaceId, snapshot) => {
        savedSnapshots.push(snapshot);
        return Effect.succeed({
          saved: snapshot.items.length,
          removed: 0,
          fetching: 0,
          skipped: 0,
        });
      },
      importDrafts: (_workspaceId, snapshot) => {
        draftSnapshots.push(snapshot);
        return Effect.succeed({
          saved: snapshot.drafts.length,
          kept: 0,
          removed: 0,
          skipped: 0,
        });
      },
      typingSeen: (seen) =>
        Effect.sync(() => {
          typingSeen.push(seen);
        }),
      readMarked: (marked) =>
        Effect.sync(() => {
          readMarked.push(marked);
        }),
      importThreads: (_workspaceId, snapshot) => {
        threadSnapshots.push(snapshot);
        return Effect.succeed({
          following: snapshot.threads.length,
          unfollowed: 0,
          behind: options.behind ?? [],
          skipped: 0,
        });
      },
    })
  );
  const threadImports: (readonly FollowedThreadKey[])[] = [];
  const imports = Layer.succeed(
    SlackImport,
    SlackImport.of({
      focus: () => Effect.void,
      idle: Effect.void,
      refresh: () => Effect.void,
      threads: (_workspaceId, threads) =>
        Effect.sync(() => {
          threadImports.push(threads);
        }),
      statuses: Stream.empty,
    })
  );

  return {
    connection,
    connectionReads: () => connectionReads,
    batches,
    columnChecks,
    threadSnapshots,
    sidebarSnapshots,
    agentStatusSeen,
    savedSnapshots,
    draftSnapshots,
    typingSeen,
    readMarked,
    threadImports,
    layer,
    imports,
    stored: (id: string) => channels.get(id)?.stored ?? new Set<string>(),
  };
};
